import { statSync } from "node:fs";
import { join } from "node:path";
import { execCommand } from "./exec.js";

export interface WorkspaceFile {
	path: string;
	size: number;
	mtime: number;
}

export interface WorkspaceScanResult {
	cwd: string;
	isGitRepo: boolean;
	files: WorkspaceFile[];
	gitModified: string[];
	gitStaged: string[];
	gitUntracked: string[];
	scannedAt: number;
}

const SCAN_TTL_MS = 30_000;

/**
 * Indexes workspace files using git (or filesystem fallback) and surfaces
 * git status signals (modified, staged, untracked). Results are cached for
 * 30 seconds.
 */
export class WorkspaceScanner {
	private _cached: WorkspaceScanResult | null = null;
	private _lastScanTime = 0;

	constructor(private readonly cwd: string) {}

	async scan(force = false): Promise<WorkspaceScanResult> {
		const now = Date.now();
		if (!force && this._cached !== null && now - this._lastScanTime < SCAN_TTL_MS) {
			return this._cached;
		}
		this._lastScanTime = now;
		this._cached = await this._performScan();
		return this._cached;
	}

	private async _performScan(): Promise<WorkspaceScanResult> {
		const lsResult = await execCommand(
			"git",
			["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
			this.cwd,
			{ timeout: 8000 },
		);
		const isGitRepo = lsResult.code === 0;

		let files: WorkspaceFile[] = [];
		if (isGitRepo && lsResult.stdout) {
			const paths = lsResult.stdout.split("\0").filter(Boolean);
			files = paths.map((p) => {
				try {
					const s = statSync(join(this.cwd, p));
					return { path: p, size: s.size, mtime: s.mtimeMs };
				} catch {
					return { path: p, size: 0, mtime: 0 };
				}
			});
		}

		const gitModified: string[] = [];
		const gitStaged: string[] = [];
		const gitUntracked: string[] = [];

		if (isGitRepo) {
			const statusResult = await execCommand("git", ["status", "--short", "--porcelain", "-z"], this.cwd, {
				timeout: 5000,
			});
			if (statusResult.code === 0 && statusResult.stdout) {
				const entries = statusResult.stdout.split("\0").filter(Boolean);
				for (const entry of entries) {
					if (entry.length < 3) continue;
					const x = entry[0]!;
					const y = entry[1]!;
					const filePath = entry.slice(3);
					if (x === "?" && y === "?") {
						gitUntracked.push(filePath);
					} else {
						if (x !== " " && x !== "!") gitStaged.push(filePath);
						if (y === "M" || y === "D" || y === "A") gitModified.push(filePath);
					}
				}
			}
		}

		return {
			cwd: this.cwd,
			isGitRepo,
			files,
			gitModified,
			gitStaged,
			gitUntracked,
			scannedAt: Date.now(),
		};
	}
}
