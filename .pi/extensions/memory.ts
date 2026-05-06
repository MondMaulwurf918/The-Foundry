import { Type } from "@mariozechner/pi-ai";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { defineTool, MemoryStore } from "@mariozechner/pi-coding-agent";

export default function memoryExtension(pi: ExtensionAPI) {
	const memory = new MemoryStore(".smith/memory");

	// Initialize memory store
	void memory.init();

	// memory_store tool
	pi.registerTool(
		defineTool({
			name: "memory_store",
			label: "memory store",
			description: "Store information in persistent memory for later recall. Use for important facts, decisions, or context.",
			parameters: Type.Object({
				content: Type.String({ description: "Content to store in memory" }),
				tags: Type.Optional(Type.Array(Type.String(), { description: "Tags for categorization and retrieval" })),
				context: Type.Optional(Type.String({ description: "Context about why this was stored" })),
			}),
			async execute(_toolCallId, params) {
				const { content, tags, context } = params as {
					content: string;
					tags?: string[];
					context?: string;
				};
				const entry = await memory.store(content, tags ?? [], context ?? "");
				return {
					content: [{ type: "text", text: `Stored: "${content.slice(0, 100)}" [${entry.id}]` }],
					details: undefined,
				};
			},
		}),
	);

	// memory_recall tool
	pi.registerTool(
		defineTool({
			name: "memory_recall",
			label: "memory recall",
			description: "Search persistent memory for stored information. Returns relevant memories matching the query.",
			parameters: Type.Object({
				query: Type.String({ description: "Search query" }),
				limit: Type.Optional(Type.Number({ description: "Max results (default: 5)" })),
			}),
			async execute(_toolCallId, params) {
				const { query, limit } = params as { query: string; limit?: number };
				const entries = await memory.recall(query, limit ?? 5);
				if (entries.length === 0) {
					return { content: [{ type: "text", text: "No matching memories." }], details: undefined };
				}
				const lines = entries.map(
					(e) => `[${e.id.slice(0, 8)}] ${e.timestamp.slice(0, 10)} | ${e.content.slice(0, 120)}`,
				);
				return { content: [{ type: "text", text: lines.join("\n") }], details: undefined };
			},
		}),
	);

	// Command to check memory count
	pi.registerCommand("memory:stats", {
		description: "Show memory store statistics",
		handler: async (_args, ctx) => {
			ctx.ui.notify(`Memory store: ${memory.count} entries`, "info");
		},
	});
}
