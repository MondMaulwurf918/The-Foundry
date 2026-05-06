import type { AgentTool } from "@mariozechner/pi-agent-core";
import { Text } from "@mariozechner/pi-tui";
import { Type } from "typebox";
import type { ToolDefinition } from "../extensions/types.js";
import type { MemoryStore } from "../memory-store.js";
import { wrapToolDefinition } from "./tool-definition-wrapper.js";

export interface MemoryToolOptions {
	memory: MemoryStore;
}

// ============================================================================
// memory_store
// ============================================================================

const memoryStoreSchema = Type.Object({
	content: Type.String({ description: "Content to store in memory" }),
	tags: Type.Optional(Type.Array(Type.String(), { description: "Tags for retrieval" })),
	context: Type.Optional(Type.String({ description: "Context about when/why this memory was stored" })),
});

export function createMemoryStoreToolDefinition(
	options: MemoryToolOptions,
): ToolDefinition<typeof memoryStoreSchema, undefined> {
	const { memory } = options;
	return {
		name: "memory_store",
		label: "memory store",
		description:
			"Store information in persistent memory for later recall. Use for important facts, decisions, or context.",
		promptSnippet: "Store information in memory",
		promptGuidelines: [
			"Use memory_store for important facts, user preferences, or decisions the user would want recalled later.",
			"Use tags to categorize memories for targeted retrieval.",
		],
		parameters: memoryStoreSchema,
		async execute(_toolCallId, { content, tags, context }: { content: string; tags?: string[]; context?: string }) {
			const entry = await memory.store(content, tags ?? [], context ?? "");
			return {
				content: [{ type: "text" as const, text: `Stored in memory: "${content.slice(0, 100)}" (${entry.id})` }],
				details: undefined,
			};
		},
		renderCall(args, theme) {
			const content = (args as { content?: string })?.content || "";
			const preview = content.length > 60 ? `${content.slice(0, 57)}...` : content;
			return new Text(`${theme.fg("toolTitle", theme.bold("memory_store"))} ${theme.fg("dim", preview)}`, 0, 0);
		},
		renderResult(result, _options, _theme, ctx) {
			const text =
				result.content?.map((c) => (c.type === "text" ? (c as { text: string }).text : "")).join("\n") || "";
			const component = (ctx.lastComponent as Text | undefined) ?? new Text("", 0, 0);
			component.setText(text);
			return component;
		},
	};
}

// ============================================================================
// memory_recall
// ============================================================================

const memoryRecallSchema = Type.Object({
	query: Type.String({ description: "Search query to recall memories" }),
	limit: Type.Optional(Type.Number({ description: "Maximum results (default: 5)" })),
});

export function createMemoryRecallToolDefinition(
	options: MemoryToolOptions,
): ToolDefinition<typeof memoryRecallSchema, undefined> {
	const { memory } = options;
	return {
		name: "memory_recall",
		label: "memory recall",
		description: "Search persistent memory for stored information. Returns relevant memories matching the query.",
		promptSnippet: "Search stored memories",
		promptGuidelines: [
			"Use memory_recall to find previously stored facts, preferences, or context.",
			"Results are ranked by relevance to the query.",
		],
		parameters: memoryRecallSchema,
		async execute(_toolCallId, { query, limit }: { query: string; limit?: number }) {
			const entries = await memory.recall(query, limit ?? 5);
			if (entries.length === 0) {
				return { content: [{ type: "text" as const, text: "No matching memories found." }], details: undefined };
			}
			const lines = entries.map(
				(e) =>
					`[${e.id}] ${e.timestamp.slice(0, 10)} | ${e.content.slice(0, 120)}${e.tags.length > 0 ? ` | tags: ${e.tags.join(", ")}` : ""}`,
			);
			return { content: [{ type: "text" as const, text: lines.join("\n") }], details: undefined };
		},
		renderCall(args, theme) {
			const query = (args as { query?: string })?.query || "";
			return new Text(`${theme.fg("toolTitle", theme.bold("memory_recall"))} "${query.slice(0, 50)}"`, 0, 0);
		},
		renderResult(result, _options, _theme, ctx) {
			const text =
				result.content?.map((c) => (c.type === "text" ? (c as { text: string }).text : "")).join("\n") || "";
			const component = (ctx.lastComponent as Text | undefined) ?? new Text("", 0, 0);
			component.setText(text);
			return component;
		},
	};
}

export function createMemoryStoreTool(options: MemoryToolOptions): AgentTool<typeof memoryStoreSchema> {
	return wrapToolDefinition(createMemoryStoreToolDefinition(options));
}

export function createMemoryRecallTool(options: MemoryToolOptions): AgentTool<typeof memoryRecallSchema> {
	return wrapToolDefinition(createMemoryRecallToolDefinition(options));
}
