import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentSession } from "./agent-session.js";
import { SandboxFS } from "./sandbox-fs.js";
import {
	type SwarmBus,
	SwarmBus as SwarmBusClass,
	type SwarmConfig,
	type SwarmResult,
	type SwarmWorkerState,
	type WorkerLog,
} from "./swarm-bus.js";
import { SwarmWorker } from "./swarm-worker.js";

export interface OrchestratorOptions {
	timeoutMs?: number;
	cwd: string;
}

export interface WorkerSessionFactory {
	createSession(task: string, sandboxDir: string): Promise<AgentSession>;
}

/**
 * Swarm orchestrator. The conductor (The Smith) uses this to:
 * 1. Configure a swarm with worker tasks
 * 2. Spawn workers (via a session factory)
 * 3. Monitor progress via the bus
 * 4. Collect and merge results
 */
export class SwarmOrchestrator {
	private bus: SwarmBus;
	private workers = new Map<string, SwarmWorker>();
	private sandboxes = new Map<string, SandboxFS>();
	private timeoutMs: number;
	private cwd: string;
	private abortController = new AbortController();

	constructor(options: OrchestratorOptions) {
		this.timeoutMs = options.timeoutMs ?? 300000;
		this.cwd = options.cwd;
		this.bus = new SwarmBusClass(`swarm-${randomUUID().slice(0, 8)}`);
	}

	getBus(): SwarmBus {
		return this.bus;
	}

	/** Initialize the swarm and register all workers from config */
	async init(config: SwarmConfig): Promise<void> {
		await this.bus.init();
		for (const wc of config.workers) {
			const state: SwarmWorkerState = {
				id: `w-${wc.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
				name: wc.name,
				role: wc.role,
				task: wc.task,
				model: wc.model || "auto",
				status: "pending",
				logs: [],
				sandboxDir: join(tmpdir(), `foundry-swarm-${this.bus}`),
			};
			this.bus.registerWorker(state);
		}
	}

	/**
	 * Spawn a worker with a pre-created session.
	 * Call after init(), before start().
	 */
	async spawnWorker(workerId: string, session: AgentSession): Promise<void> {
		const state = this.bus.getWorkerStates().find((s) => s.id === workerId);
		if (!state) throw new Error(`Worker not found: ${workerId}`);

		const sandbox = new SandboxFS(join(tmpdir(), `foundry-swarm-${workerId}`));
		await sandbox.init();
		this.sandboxes.set(workerId, sandbox);

		const worker = new SwarmWorker({
			state,
			bus: this.bus,
			session,
			sandbox,
			abortController: this.abortController,
		});
		this.workers.set(workerId, worker);
	}

	/** Start all spawned workers in parallel */
	async start(): Promise<void> {
		const promises = [...this.workers.values()].map((w) => w.run());
		const timeout = new Promise<void>((resolve) => setTimeout(resolve, this.timeoutMs));
		await Promise.race([Promise.allSettled(promises), timeout.then(() => this.abortController.abort())]);
	}

	/** Get current progress */
	getProgress() {
		return this.bus.getProgress();
	}

	/** Get all worker states */
	getWorkerStates(): SwarmWorkerState[] {
		return this.bus.getWorkerStates();
	}

	/** Get logs for a specific worker */
	async getWorkerLogs(workerId: string): Promise<WorkerLog[]> {
		return this.bus.getLogs(workerId);
	}

	/** Collect and merge results from all workers */
	async collectResults(): Promise<SwarmResult> {
		const states = this.bus.getWorkerStates();
		const mergedFiles: string[] = [];
		const conflicts: string[] = [];

		for (const state of states) {
			if (state.resultSummary) {
				mergedFiles.push(state.resultSummary);
			}
		}

		// Merge all sandbox changes into the cwd
		for (const [workerId, sandbox] of this.sandboxes) {
			const pending = sandbox.getPending();
			if (pending.length > 0) {
				try {
					await sandbox.commit();
					for (const change of pending) {
						mergedFiles.push(change.targetPath);
					}
				} catch {
					conflicts.push(`Failed to apply changes from worker ${workerId}`);
				}
			}
		}

		return { workers: states, mergedFiles, conflicts };
	}

	/** Cleanup all resources */
	async cleanup(): Promise<void> {
		this.abortController.abort();
		for (const [, sandbox] of this.sandboxes) {
			try {
				await sandbox.discard();
			} catch {
				/* ignore */
			}
		}
		await this.bus.cleanup();
		this.workers.clear();
		this.sandboxes.clear();
	}
}
