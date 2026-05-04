import { existsSync, readFileSync } from "node:fs";
import { unlink, writeFile } from "node:fs/promises";

export interface SnapshotEntry {
	id: string;
	timestamp: Date;
	path: string;
	existed: boolean;
	content: string | null;
	operation: "write" | "edit";
}

/**
 * Captures file state before each mutation (write/edit) and allows restoring
 * any or all files to their pre-mutation state.
 */
export class SnapshotManager {
	private snapshots: SnapshotEntry[] = [];

	async captureFile(absolutePath: string, operation: "write" | "edit"): Promise<void> {
		const existed = existsSync(absolutePath);
		const content = existed ? readFileSync(absolutePath, "utf-8") : null;
		this.snapshots.push({
			id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
			timestamp: new Date(),
			path: absolutePath,
			existed,
			content,
			operation,
		});
	}

	getSnapshots(): readonly SnapshotEntry[] {
		return this.snapshots;
	}

	getMutatedPaths(): Set<string> {
		return new Set(this.snapshots.map((s) => s.path));
	}

	/**
	 * Restore every mutated file to its earliest captured state (original before
	 * the session touched it).
	 */
	async restoreAll(): Promise<void> {
		const earliest = new Map<string, SnapshotEntry>();
		for (const entry of this.snapshots) {
			if (!earliest.has(entry.path)) {
				earliest.set(entry.path, entry);
			}
		}
		for (const entry of earliest.values()) {
			await this.applySnapshot(entry);
		}
	}

	async restoreSnapshot(id: string): Promise<void> {
		const entry = this.snapshots.find((s) => s.id === id);
		if (!entry) throw new Error(`Snapshot not found: ${id}`);
		await this.applySnapshot(entry);
	}

	clear(): void {
		this.snapshots = [];
	}

	private async applySnapshot(entry: SnapshotEntry): Promise<void> {
		if (!entry.existed || entry.content === null) {
			try {
				await unlink(entry.path);
			} catch {
				// File may already be gone
			}
		} else {
			await writeFile(entry.path, entry.content, "utf-8");
		}
	}
}
