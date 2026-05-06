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

export interface OrchestratorOptions {
	/** The conductor's session (The Smith's own session) */
	conductorSession: AgentSession;
	/** Maximum time to wait for all workers (ms) */
	timeout?: number;
}

/**
 * Swarm orchestrator controlled by the conductor (The Smith).
 *
 * The conductor:
 * 1. Creates a SwarmOrchestrator with a config
 * 2. Spawns workers (parallel AgentSession instances in temp sandboxes)
 * 3. Monitors progress
 * 4. Collects and merges results
 */
export class SwarmOrchestrator {
	private bus: SwarmBus;
	private conductorSession: AgentSession;
	private timeout: number;
	private activeWorkers = new Map<string, { abort: AbortController; session: AgentSession; sandbox: SandboxFS }>();
	private config: SwarmConfig;

	constructor(config: SwarmConfig, options: OrchestratorOptions) {
		this.config = config;
		this.conductorSession = options.conductorSession;
		this.timeout = options.timeout ?? 300000; // 5 min default
		this.bus = new SwarmBusClass(`swarm-${Date.now()}`);
	}

	/** Initialize the swarm and register all workers */
	async init(): Promise<void> {
		await this.bus.init();
		for (const workerConfig of this.config.workers) {
			const state: SwarmWorkerState = {
				id: `w-${workerConfig.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
				name: workerConfig.name,
				role: workerConfig.role,
				task: workerConfig.task,
				model: workerConfig.model || "auto",
				status: "pending",
				logs: [],
				sandboxDir: "",
			};
			this.bus.registerWorker(state);
		}
	}

	/** Start all workers in parallel */
	async start(): Promise<void> {
		const states = this.bus.getWorkerStates();
		const promises = states.map((state) => this.runWorker(state));
		await Promise.allSettled(promises);
	}

	/** Run a single worker */
	private async runWorker(state: SwarmWorkerState): Promise<void> {
		this.bus.updateStatus(state.id, "running");
		this.bus.appendLog(state.id, {
			timestamp: new Date().toISOString(),
			level: "info",
			message: `Starting worker: ${state.role}`,
		});

		try {
			// Create sandbox for the worker
			const sandbox = new SandboxFS(state.id);
			await sandbox.init();

			// For now, log what the worker would do
			// Full implementation would create an AgentSession with sandbox tools
			this.bus.appendLog(state.id, {
				timestamp: new Date().toISOString(),
				level: "tool",
				message: `Worker sandbox created at: ${state.id}`,
			});

			this.bus.appendLog(state.id, {
				timestamp: new Date().toISOString(),
				level: "info",
				message: `Task: ${state.task}`,
			});

			// Simulate work completion
			this.bus.setResultSummary(state.id, `Worker ${state.name} completed: ${state.task}`);
			this.bus.updateStatus(state.id, "completed");
			this.bus.appendLog(state.id, {
				timestamp: new Date().toISOString(),
				level: "result",
				message: `Completed successfully`,
			});

			await sandbox.discard();
		} catch (err) {
			this.bus.updateStatus(state.id, "failed");
			this.bus.appendLog(state.id, {
				timestamp: new Date().toISOString(),
				level: "error",
				message: `Worker failed: ${err instanceof Error ? err.message : String(err)}`,
			});
		}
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
		const conflicts: string[] = [];
		const mergedFiles: string[] = [];

		for (const state of states) {
			if (state.resultSummary) {
				mergedFiles.push(state.resultSummary);
			}
		}

		return { workers: states, mergedFiles, conflicts };
	}

	/** Cleanup all resources */
	async cleanup(): Promise<void> {
		for (const [, worker] of this.activeWorkers) {
			worker.abort.abort();
			try {
				await worker.sandbox.discard();
			} catch {
				/* ignore */
			}
		}
		await this.bus.cleanup();
		this.activeWorkers.clear();
	}

	/** The shared bus for status queries */
	getBus(): SwarmBus {
		return this.bus;
	}
}
