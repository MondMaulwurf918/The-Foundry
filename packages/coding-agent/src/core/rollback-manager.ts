import type { SnapshotEntry, SnapshotManager } from "./snapshot-manager.js";

export interface RollbackResult {
	restored: string[];
	removed: string[];
	failed: { path: string; error: string }[];
}

/**
 * Coordinates rollback operations using a SnapshotManager.
 *
 * Provides:
 * - `rollbackAll()` — restore every mutated file to its earliest snapshot
 * - `rollbackFile(path)` — restore a single file to its pre-mutation state
 * - `hasDirtyFiles()` — check if any file has been mutated this session
 * - `getMutatedPaths()` — list of paths touched by the current session
 * - `getSnapshots()` — raw snapshot entries for the Context Inspector UI
 */
export class RollbackManager {
	constructor(private readonly snapshots: SnapshotManager) {}

	/**
	 * Returns true if any write/edit tool has been executed this session.
	 */
	hasDirtyFiles(): boolean {
		return this.snapshots.getMutatedPaths().size > 0;
	}

	/**
	 * Unique paths that have been mutated this session.
	 */
	getMutatedPaths(): Set<string> {
		return this.snapshots.getMutatedPaths();
	}

	/**
	 * All snapshot entries (for UI inspection / debugging).
	 */
	getSnapshots(): readonly SnapshotEntry[] {
		return this.snapshots.getSnapshots();
	}

	/**
	 * Restore every mutated file to its earliest captured state.
	 * Files that did not exist before the mutation are deleted.
	 */
	async rollbackAll(): Promise<RollbackResult> {
		const result: RollbackResult = { restored: [], removed: [], failed: [] };
		const earliest = new Map<string, SnapshotEntry>();
		for (const entry of this.snapshots.getSnapshots()) {
			if (!earliest.has(entry.path)) {
				earliest.set(entry.path, entry);
			}
		}

		for (const entry of earliest.values()) {
			try {
				if (!entry.existed || entry.content === null) {
					const { unlink } = await import("node:fs/promises");
					await unlink(entry.path);
					result.removed.push(entry.path);
				} else {
					const { writeFile } = await import("node:fs/promises");
					await writeFile(entry.path, entry.content, "utf-8");
					result.restored.push(entry.path);
				}
			} catch (err) {
				result.failed.push({
					path: entry.path,
					error: err instanceof Error ? err.message : String(err),
				});
			}
		}

		return result;
	}

	/**
	 * Restore a single file to its pre-mutation state.
	 */
	async rollbackFile(path: string): Promise<{ restored: boolean; removed: boolean; error?: string }> {
		const entries = this.snapshots.getSnapshots().filter((s) => s.path === path);
		if (entries.length === 0) {
			return { restored: false, removed: false, error: "No snapshot for this file" };
		}
		const entry = entries[0];
		try {
			if (!entry.existed || entry.content === null) {
				const { unlink } = await import("node:fs/promises");
				await unlink(entry.path);
				return { restored: false, removed: true };
			}
			const { writeFile } = await import("node:fs/promises");
			await writeFile(entry.path, entry.content, "utf-8");
			return { restored: true, removed: false };
		} catch (err) {
			return {
				restored: false,
				removed: false,
				error: err instanceof Error ? err.message : String(err),
			};
		}
	}

	/**
	 * Clear all recorded snapshots. Call when a session is committed / finalized.
	 */
	clear(): void {
		this.snapshots.clear();
	}
}
