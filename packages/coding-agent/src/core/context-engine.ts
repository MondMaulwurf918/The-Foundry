import type { WorkspaceScanner, WorkspaceScanResult } from "./workspace-scanner.js";

export interface ScoredFile {
	path: string;
	score: number;
	gitStatus: "modified" | "staged" | "untracked" | undefined;
}

function tokenize(text: string): string[] {
	return text
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter((t) => t.length > 1);
}

function scorePathAgainstTerms(filePath: string, terms: string[]): number {
	if (terms.length === 0) return 0;
	const pathLower = filePath.toLowerCase();
	const pathTokens = new Set(tokenize(filePath));
	let score = 0;
	for (const term of terms) {
		if (pathTokens.has(term)) {
			score += 10;
		} else if (pathLower.includes(term)) {
			score += 3;
		}
	}
	const depth = filePath.split("/").length;
	return score * (1 - Math.min(depth, 10) * 0.02);
}

function buildDirectoryTree(files: string[], maxDepth = 3): string {
	const tree = new Map<string, Set<string>>();

	const ensure = (key: string): Set<string> => {
		let s = tree.get(key);
		if (!s) {
			s = new Set();
			tree.set(key, s);
		}
		return s;
	};

	for (const file of files) {
		const parts = file.split("/");
		for (let d = 1; d <= Math.min(parts.length, maxDepth); d++) {
			const parent = parts.slice(0, d - 1).join("/") || ".";
			const child = parts.slice(0, d).join("/");
			ensure(parent).add(child);
		}
	}

	function renderNode(node: string, depth: number): string {
		const children = tree.get(node);
		if (!children || children.size === 0) return "";
		const prefix = "  ".repeat(depth);
		const lines: string[] = [];
		for (const child of [...children].sort()) {
			const name = child.split("/").pop() ?? child;
			const childCount = tree.get(child)?.size ?? 0;
			const suffix = childCount > 0 ? ` (${childCount})` : "";
			lines.push(`${prefix}${name}/${suffix}`);
			if (depth < maxDepth - 1) {
				const sub = renderNode(child, depth + 1);
				if (sub) lines.push(sub);
			}
		}
		return lines.join("\n");
	}

	return renderNode(".", 0);
}

function resolveGitStatus(
	path: string,
	stagedSet: Set<string>,
	modifiedSet: Set<string>,
	untrackedSet: Set<string>,
): ScoredFile["gitStatus"] {
	if (stagedSet.has(path)) return "staged";
	if (modifiedSet.has(path)) return "modified";
	if (untrackedSet.has(path)) return "untracked";
	return undefined;
}

/**
 * Scores workspace files against a query and assembles workspace context summaries.
 * Scoring is path-based BM25 with a 2× boost for git-modified files.
 */
export class ContextEngine {
	constructor(private readonly scanner: WorkspaceScanner) {}

	/**
	 * Returns a compact workspace summary: git status + directory tree.
	 * Safe to display in the UI or inject into the system prompt.
	 */
	async buildWorkspaceSummary(): Promise<string> {
		const result = await this.scanner.scan();
		const lines: string[] = [];

		if (result.isGitRepo) {
			const statusLines: string[] = [];
			if (result.gitStaged.length > 0) {
				statusLines.push(`  Staged:    ${result.gitStaged.join(", ")}`);
			}
			if (result.gitModified.length > 0) {
				statusLines.push(`  Modified:  ${result.gitModified.join(", ")}`);
			}
			if (result.gitUntracked.length > 0 && result.gitUntracked.length <= 5) {
				statusLines.push(`  Untracked: ${result.gitUntracked.join(", ")}`);
			} else if (result.gitUntracked.length > 5) {
				statusLines.push(`  Untracked: ${result.gitUntracked.length} files`);
			}
			if (statusLines.length > 0) {
				lines.push("## Git Status");
				lines.push(...statusLines);
				lines.push("");
			}
		}

		if (result.files.length > 0) {
			const filePaths = result.files.map((f) => f.path);
			lines.push("## Project Structure");
			lines.push(buildDirectoryTree(filePaths, 3));
		}

		return lines.join("\n");
	}

	/**
	 * Scores all workspace files against a query.
	 * Returns up to `maxFiles` results sorted by descending score.
	 * If query is empty, returns recently git-modified files first.
	 */
	async findRelevantFiles(query: string, maxFiles = 10): Promise<ScoredFile[]> {
		const result = await this.scanner.scan();
		return this._scoreResult(result, query, maxFiles);
	}

	private _scoreResult(result: WorkspaceScanResult, query: string, maxFiles: number): ScoredFile[] {
		const stagedSet = new Set(result.gitStaged);
		const modifiedSet = new Set(result.gitModified);
		const untrackedSet = new Set(result.gitUntracked);
		const terms = tokenize(query);

		if (terms.length === 0) {
			const changed = [...result.gitStaged, ...result.gitModified].slice(0, maxFiles).map((p) => ({
				path: p,
				score: 100,
				gitStatus: resolveGitStatus(p, stagedSet, modifiedSet, untrackedSet),
			}));
			return changed;
		}

		const scored: ScoredFile[] = [];
		for (const f of result.files) {
			let score = scorePathAgainstTerms(f.path, terms);
			if (score === 0) continue;
			if (stagedSet.has(f.path) || modifiedSet.has(f.path)) score *= 2;
			scored.push({
				path: f.path,
				score,
				gitStatus: resolveGitStatus(f.path, stagedSet, modifiedSet, untrackedSet),
			});
		}

		return scored.sort((a, b) => b.score - a.score).slice(0, maxFiles);
	}
}
