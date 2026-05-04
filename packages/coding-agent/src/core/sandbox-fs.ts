import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import type { EditOperations } from "./tools/edit.js";
import type { WriteOperations } from "./tools/write.js";

export interface PendingChange {
	/** Absolute path to the sandbox copy of the file */
	sandboxPath: string;
	/** Absolute path to the target file in the working tree */
	targetPath: string;
	/** Operation type */
	operation: "write" | "edit";
	/** Original content before change (null if file didn't exist) */
	originalContent: string | null;
	/** New content in the sandbox */
	newContent: string;
}

export interface ApplyResult {
	applied: string[];
	failed: { path: string; error: string }[];
}

/**
 * Isolated sandbox for staging file mutations.
 *
 * Instead of writing directly to the working tree, tools write to a temp
 * sandbox directory. Changes are only applied to the working tree when
 * commit() is called.
 */
export class SandboxFS {
	private sandboxRoot: string;
	private cwd: string;
	private pending = new Map<string, PendingChange>();

	constructor(cwd: string) {
		this.cwd = cwd;
		this.sandboxRoot = join(cwd, ".smith-sandbox");
	}

	/** Absolute path in sandbox for a given target path */
	private sandboxPathFor(targetPath: string): string {
		const rel = relative(this.cwd, resolve(this.cwd, targetPath));
		return join(this.sandboxRoot, rel);
	}

	async init(): Promise<void> {
		// Remove stale sandbox from previous runs
		try {
			await rm(this.sandboxRoot, { recursive: true, force: true });
		} catch {
			// ignore
		}
		await mkdir(this.sandboxRoot, { recursive: true });
	}

	/** Check if a given target path has a pending change */
	hasPending(targetPath: string): boolean {
		return this.pending.has(resolve(this.cwd, targetPath));
	}

	/** All pending changes */
	getPending(): PendingChange[] {
		return [...this.pending.values()];
	}

	/** Mutable list of files held in sandbox */
	getPendingPaths(): Set<string> {
		return new Set([...this.pending.values()].map((c) => c.targetPath));
	}

	/**
	 * Copy a file from the working tree into the sandbox (for edit pre-read).
	 * Returns the sandbox path.
	 */
	async mirror(targetPath: string): Promise<string> {
		const absTarget = resolve(this.cwd, targetPath);
		const sandboxPath = this.sandboxPathFor(absTarget);
		await mkdir(dirname(sandboxPath), { recursive: true });
		await writeFile(sandboxPath, await readFile(absTarget, "utf-8"), "utf-8");
		return sandboxPath;
	}

	/** Stage a write to the sandbox (content already written to sandboxPath) */
	stageWrite(targetPath: string, originalContent: string | null, newContent: string): void {
		const absTarget = resolve(this.cwd, targetPath);
		const sandboxPath = this.sandboxPathFor(absTarget);
		this.pending.set(absTarget, {
			sandboxPath,
			targetPath: absTarget,
			operation: "write",
			originalContent,
			newContent,
		});
	}

	/** Stage an edit to the sandbox (content already written to sandboxPath) */
	stageEdit(targetPath: string, originalContent: string | null, newContent: string): void {
		const absTarget = resolve(this.cwd, targetPath);
		const sandboxPath = this.sandboxPathFor(absTarget);
		this.pending.set(absTarget, {
			sandboxPath,
			targetPath: absTarget,
			operation: "edit",
			originalContent,
			newContent,
		});
	}

	/**
	 * Apply all pending changes to the working tree.
	 * Returns list of applied paths and any failures.
	 */
	async commit(): Promise<ApplyResult> {
		const applied: string[] = [];
		const failed: { path: string; error: string }[] = [];

		for (const change of this.pending.values()) {
			try {
				await mkdir(dirname(change.targetPath), { recursive: true });
				const content = await readFile(change.sandboxPath, "utf-8");
				await writeFile(change.targetPath, content, "utf-8");
				applied.push(change.targetPath);
			} catch (err) {
				failed.push({
					path: change.targetPath,
					error: err instanceof Error ? err.message : String(err),
				});
			}
		}

		this.pending.clear();
		return { applied, failed };
	}

	/** Discard all pending changes */
	async discard(): Promise<void> {
		this.pending.clear();
		try {
			await rm(this.sandboxRoot, { recursive: true, force: true });
		} catch {
			// ignore
		}
	}

	/**
	 * Create sandboxed WriteOperations.
	 * Writes go to sandbox, not working tree.
	 */
	createWriteOperations(): WriteOperations {
		return {
			writeFile: async (absolutePath: string, content: string) => {
				const sandboxPath = this.sandboxPathFor(absolutePath);
				await mkdir(dirname(sandboxPath), { recursive: true });
				await writeFile(sandboxPath, content, "utf-8");

				let original = null;
				try {
					original = await readFile(absolutePath, "utf-8");
				} catch {
					// file doesn't exist
				}

				this.stageWrite(absolutePath, original, content);
			},
			mkdir: async (_dir: string) => {
				// mkdir for parent dirs is a no-op in sandbox mode;
				// parent dirs are created during commit
			},
		};
	}

	/**
	 * Create sandboxed EditOperations.
	 * Reads come from working tree for original content,
	 * writes go to sandbox.
	 */
	createEditOperations(): EditOperations {
		return {
			readFile: async (path: string) => {
				// Read from working tree (the original content)
				return readFile(path);
			},
			writeFile: async (absolutePath: string, content: string) => {
				const sandboxPath = this.sandboxPathFor(absolutePath);
				await mkdir(dirname(sandboxPath), { recursive: true });
				await writeFile(sandboxPath, content, "utf-8");

				let original = null;
				try {
					original = await readFile(absolutePath, "utf-8");
				} catch {
					// file doesn't exist
				}

				this.stageEdit(absolutePath, original, content);
			},
			access: async (path: string) => {
				// Check working tree access
				const { access } = await import("node:fs/promises");
				const { constants } = await import("node:fs");
				await access(path, constants.R_OK | constants.W_OK);
			},
		};
	}
}
