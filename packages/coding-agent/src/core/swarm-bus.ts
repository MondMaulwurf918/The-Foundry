import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type WorkerStatus = "pending" | "running" | "completed" | "failed";

export interface WorkerLog {
	timestamp: string;
	level: "info" | "warn" | "error" | "tool" | "result";
	message: string;
}

export interface SwarmWorkerState {
	id: string;
	name: string;
	role: string;
	task: string;
	model: string;
	status: WorkerStatus;
	logs: WorkerLog[];
	resultSummary?: string;
	sandboxDir: string;
	startedAt?: string;
	completedAt?: string;
}

export interface SwarmConfig {
	goal: string;
	workers: Array<{
		name: string;
		role: string;
		task: string;
		model?: string;
	}>;
	mergeStrategy: "auto" | "manual";
}

export interface SwarmResult {
	workers: SwarmWorkerState[];
	mergedFiles: string[];
	conflicts: string[];
}

/**
 * Shared bus for swarm worker communication.
 * Workers write logs here, conductor reads them.
 */
export class SwarmBus {
	private workers = new Map<string, SwarmWorkerState>();
	private swarmLogDir: string;

	constructor(swarmId: string) {
		this.swarmLogDir = join(tmpdir(), `foundry-swarm-${swarmId}`);
	}

	async init(): Promise<void> {
		await mkdir(this.swarmLogDir, { recursive: true });
	}

	getLogDir(): string {
		return this.swarmLogDir;
	}

	registerWorker(state: SwarmWorkerState): void {
		this.workers.set(state.id, state);
		void this.writeLog(state.id, {
			timestamp: new Date().toISOString(),
			level: "info",
			message: `Worker "${state.name}" registered for: ${state.task}`,
		});
	}

	updateStatus(workerId: string, status: WorkerStatus): void {
		const w = this.workers.get(workerId);
		if (!w) return;
		w.status = status;
		if (status === "running") w.startedAt = new Date().toISOString();
		if (status === "completed" || status === "failed") w.completedAt = new Date().toISOString();
	}

	appendLog(workerId: string, log: WorkerLog): void {
		const w = this.workers.get(workerId);
		if (!w) return;
		w.logs.push(log);
		void this.writeLog(workerId, log);
	}

	setResultSummary(workerId: string, summary: string): void {
		const w = this.workers.get(workerId);
		if (!w) return;
		w.resultSummary = summary;
	}

	async writeLog(workerId: string, log: WorkerLog): Promise<void> {
		try {
			const logPath = join(this.swarmLogDir, `${workerId}.jsonl`);
			await writeFile(logPath, `${JSON.stringify(log)}\n`, { flag: "a" });
		} catch {
			// ignore log write errors
		}
	}

	async getLogs(workerId: string): Promise<WorkerLog[]> {
		try {
			const logPath = join(this.swarmLogDir, `${workerId}.jsonl`);
			if (!existsSync(logPath)) return [];
			const content = await readFile(logPath, "utf-8");
			return content
				.trim()
				.split("\n")
				.filter(Boolean)
				.map((line) => {
					try {
						return JSON.parse(line) as WorkerLog;
					} catch {
						return null;
					}
				})
				.filter((l): l is WorkerLog => l !== null);
		} catch {
			return [];
		}
	}

	getWorkerStates(): SwarmWorkerState[] {
		return [...this.workers.values()];
	}

	getProgress(): { total: number; pending: number; running: number; completed: number; failed: number } {
		let pending = 0,
			running = 0,
			completed = 0,
			failed = 0;
		for (const w of this.workers.values()) {
			switch (w.status) {
				case "pending":
					pending++;
					break;
				case "running":
					running++;
					break;
				case "completed":
					completed++;
					break;
				case "failed":
					failed++;
					break;
			}
		}
		return { total: this.workers.size, pending, running, completed, failed };
	}

	async cleanup(): Promise<void> {
		try {
			await rm(this.swarmLogDir, { recursive: true, force: true });
		} catch {
			/* ignore */
		}
	}
}
