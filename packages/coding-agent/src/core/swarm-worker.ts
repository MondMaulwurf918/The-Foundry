import type { AgentSession } from "./agent-session.js";
import type { PendingChange, SandboxFS } from "./sandbox-fs.js";
import type { SwarmBus, SwarmWorkerState, WorkerLog } from "./swarm-bus.js";

export interface SwarmWorkerOptions {
	state: SwarmWorkerState;
	bus: SwarmBus;
	session: AgentSession;
	sandbox: SandboxFS;
	abortController: AbortController;
}

/**
 * A swarm worker wrapping a real AgentSession.
 * Runs tasks in its sandbox and reports progress to the bus.
 */
export class SwarmWorker {
	private state: SwarmWorkerState;
	private bus: SwarmBus;
	private session: AgentSession;
	private sandbox: SandboxFS;
	private abortController: AbortController;

	constructor(options: SwarmWorkerOptions) {
		this.state = options.state;
		this.bus = options.bus;
		this.session = options.session;
		this.sandbox = options.sandbox;
		this.abortController = options.abortController;
	}

	get id(): string {
		return this.state.id;
	}
	get name(): string {
		return this.state.name;
	}

	async run(): Promise<void> {
		this.bus.updateStatus(this.state.id, "running");
		this.log("info", `Starting: ${this.state.role} — ${this.state.task}`);

		try {
			// Prompt the worker with its task
			await this.session.prompt(this.state.task);

			// Collect pending sandbox changes
			const pending = this.sandbox.getPending();
			if (pending.length > 0) {
				this.log("tool", `Produced ${pending.length} file change(s)`);
				this.state.resultSummary = JSON.stringify({
					files: pending.map((p) => p.targetPath),
					summary: this.state.task,
				});
			}

			// Commit sandbox changes
			await this.sandbox.commit();
			this.bus.updateStatus(this.state.id, "completed");
			this.bus.setResultSummary(this.state.id, this.state.resultSummary || `Completed: ${this.state.task}`);
			this.log("result", `Worker ${this.state.name} completed`);
		} catch (err) {
			if (this.abortController.signal.aborted) {
				this.bus.updateStatus(this.state.id, "failed");
				this.log("error", "Worker aborted");
			} else {
				this.bus.updateStatus(this.state.id, "failed");
				this.log("error", `Failed: ${err instanceof Error ? err.message : String(err)}`);
			}
		}
	}

	getState(): SwarmWorkerState {
		return this.state;
	}

	getPendingChanges(): PendingChange[] {
		return this.sandbox.getPending();
	}

	async discard(): Promise<void> {
		await this.sandbox.discard();
	}

	private log(level: WorkerLog["level"], message: string): void {
		this.bus.appendLog(this.state.id, {
			timestamp: new Date().toISOString(),
			level,
			message,
		});
	}
}
