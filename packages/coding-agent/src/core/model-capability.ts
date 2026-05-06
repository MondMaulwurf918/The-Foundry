import type { Model } from "@mariozechner/pi-ai";

export interface ModelCapability {
	supportsVision: boolean;
	supportsReasoning: boolean;
	maxContext: number;
	maxTokens: number;
}

export function getModelCapability(model: Model<any>): ModelCapability {
	return {
		supportsVision: model.input?.includes("image") ?? false,
		supportsReasoning: model.reasoning ?? false,
		maxContext: model.contextWindow ?? 128000,
		maxTokens: model.maxTokens ?? 16384,
	};
}

/**
 * Score a model for a given task.
 * Higher score = better fit.
 */
export function scoreModelForTask(
	model: Model<any>,
	task: { needsVision?: boolean; needsReasoning?: boolean; estimatedTokens?: number },
): number {
	let score = 0;
	const cap = getModelCapability(model);

	// Must-fit checks
	if (task.needsVision && !cap.supportsVision) return -1;
	if (task.needsReasoning && !cap.supportsReasoning) return -1;
	if (task.estimatedTokens && cap.maxContext < task.estimatedTokens) return -1;

	// Scoring
	if (task.needsReasoning && cap.supportsReasoning) score += 50;
	if (task.needsVision && cap.supportsVision) score += 30;
	if (cap.maxContext >= 200000) score += 20;
	if (cap.maxTokens >= 32000) score += 10;

	return score;
}

/**
 * Select the best model from a list for a given task.
 * Returns the highest-scoring model, or undefined if none fit.
 */
export function selectBestModel(
	models: Model<any>[],
	task: { needsVision?: boolean; needsReasoning?: boolean; estimatedTokens?: number },
): Model<any> | undefined {
	let bestScore = -1;
	let bestModel: Model<any> | undefined;

	for (const model of models) {
		const score = scoreModelForTask(model, task);
		if (score > bestScore) {
			bestScore = score;
			bestModel = model;
		}
	}

	return bestModel;
}
