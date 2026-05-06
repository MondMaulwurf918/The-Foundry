import type { ScoredFile } from "./context-engine.js";

export interface RerankerOptions {
	recencyWeight?: number;
	gitWeight?: number;
	pathDepthPenalty?: number;
}

const DEFAULT_OPTIONS: RerankerOptions = {
	recencyWeight: 0.3,
	gitWeight: 0.5,
	pathDepthPenalty: 0.02,
};

/**
 * Reranks context engine results using recency and git status signals.
 * High-priority work (git-modified, recently touched files) gets boosted.
 */
export function rerankFiles(files: ScoredFile[], options: RerankerOptions = {}): ScoredFile[] {
	const opts = { ...DEFAULT_OPTIONS, ...options };
	const gitWeight = opts.gitWeight ?? 0.5;

	const reranked = files.map((f) => {
		let boost = 1.0;

		// Git status boost
		if (f.gitStatus === "staged") boost *= 1 + gitWeight * 1.5;
		else if (f.gitStatus === "modified") boost *= 1 + gitWeight;
		else if (f.gitStatus === "untracked") boost *= 1 + gitWeight * 0.3;

		return {
			...f,
			score: Math.round(f.score * boost * 100) / 100,
		};
	});

	return reranked.sort((a, b) => b.score - a.score);
}

/**
 * Simple intent extraction from user query.
 * Returns keywords and detects common task patterns.
 */
export interface IntentResult {
	keywords: string[];
	taskType: "refactor" | "debug" | "add" | "explain" | "test" | "docs" | "unknown";
}

const TASK_PATTERNS: Array<{ pattern: RegExp; type: IntentResult["taskType"] }> = [
	{ pattern: /\b(refactor|clean\s*up|rewrite|restructure|reorganize)\b/i, type: "refactor" },
	{ pattern: /\b(fix|bug|debug|error|crash|broken|issue|resolve)\b/i, type: "debug" },
	{ pattern: /\b(add|create|implement|build|make|new|feature)\b/i, type: "add" },
	{ pattern: /\b(explain|what|how|why|describe|document)\b/i, type: "explain" },
	{ pattern: /\b(test|spec|coverage|assert|mock)\b/i, type: "test" },
	{ pattern: /\b(readme|changelog|docs|documentation|comment)\b/i, type: "docs" },
];

export function extractIntent(query: string): IntentResult {
	const words = query
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter((w) => w.length > 1);

	// Extract meaningful keywords (nouns, verbs over 2 chars)
	const keywords = [...new Set(words.filter((w) => w.length > 2))];

	let taskType: IntentResult["taskType"] = "unknown";
	for (const { pattern, type } of TASK_PATTERNS) {
		if (pattern.test(query)) {
			taskType = type;
			break;
		}
	}

	return { keywords, taskType };
}
