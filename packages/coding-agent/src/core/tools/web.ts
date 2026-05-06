import type { AgentTool } from "@mariozechner/pi-agent-core";
import { Text, truncateToWidth } from "@mariozechner/pi-tui";
import { Type } from "typebox";
import type { ToolDefinition } from "../extensions/types.js";
import { wrapToolDefinition } from "./tool-definition-wrapper.js";

// ============================================================================
// web_fetch
// ============================================================================

const webFetchSchema = Type.Object({
	url: Type.String({ description: "URL to fetch content from" }),
	maxLength: Type.Optional(Type.Number({ description: "Maximum characters to return (default: 5000)" })),
});

export type WebFetchToolInput = { url: string; maxLength?: number };

function extractTextFromContent(content: Array<{ type: string; text?: string }>): string {
	const parts: string[] = [];
	for (const c of content) {
		if (c.type === "text" && c.text !== undefined) parts.push(c.text);
	}
	return parts.join("\n");
}

export function createWebFetchToolDefinition(): ToolDefinition<typeof webFetchSchema, undefined> {
	return {
		name: "web_fetch",
		label: "web fetch",
		description: "Fetch content from a URL and return as text. Use for reading documentation or API responses.",
		promptSnippet: "Fetch web page content",
		promptGuidelines: ["Use web_fetch to read documentation or API responses from URLs."],
		parameters: webFetchSchema,
		async execute(_toolCallId, { url, maxLength }: { url: string; maxLength?: number }) {
			try {
				const controller = new AbortController();
				const timer = setTimeout(() => controller.abort(), 15000);
				const res = await fetch(url, { signal: controller.signal, headers: { "User-Agent": "The-Smith/1.0" } });
				clearTimeout(timer);
				if (!res.ok)
					return { content: [{ type: "text" as const, text: `HTTP ${res.status}` }], details: undefined };
				const limit = maxLength ?? 5000;
				const text = await res.text();
				const stripped = text
					.replace(/<[^>]*>/g, " ")
					.replace(/\s+/g, " ")
					.trim();
				const truncated = stripped.length > limit ? `${stripped.slice(0, limit)}... [truncated]` : stripped;
				return { content: [{ type: "text" as const, text: truncated }], details: undefined };
			} catch (err) {
				return {
					content: [
						{
							type: "text" as const,
							text: `web_fetch failed: ${err instanceof Error ? err.message : String(err)}`,
						},
					],
					details: undefined,
				};
			}
		},
		renderCall(args, theme) {
			const url = (args as { url?: string })?.url || "";
			return new Text(
				`${theme.fg("toolTitle", theme.bold("web_fetch"))} ${theme.fg("accent", truncateToWidth(url, 60, ""))}`,
				0,
				0,
			);
		},
		renderResult(result, _options, _theme, ctx) {
			const text = result.content ? extractTextFromContent(result.content) : "";
			const component = (ctx.lastComponent as Text | undefined) ?? new Text("", 0, 0);
			component.setText(text);
			return component;
		},
	};
}

// ============================================================================
// web_search
// ============================================================================

const webSearchSchema = Type.Object({
	query: Type.String({ description: "Search query" }),
});

export type WebSearchToolInput = { query: string };

export function createWebSearchToolDefinition(): ToolDefinition<typeof webSearchSchema, undefined> {
	return {
		name: "web_search",
		label: "web search",
		description: "Search the web using DuckDuckGo and return results.",
		promptSnippet: "Search the web",
		promptGuidelines: ["Use web_search for current information not available locally."],
		parameters: webSearchSchema,
		async execute(_toolCallId, { query }: { query: string }) {
			try {
				const controller = new AbortController();
				const timer = setTimeout(() => controller.abort(), 10000);
				const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
					signal: controller.signal,
					headers: { "User-Agent": "The-Smith/1.0" },
				});
				clearTimeout(timer);
				if (!res.ok)
					return { content: [{ type: "text" as const, text: `HTTP ${res.status}` }], details: undefined };
				const html = await res.text();
				const results: string[] = [];
				const titleRegex = /class="result__title"[^>]*>.*?<a[^>]*>([^<]+)</g;
				let m = titleRegex.exec(html);
				while (m !== null) {
					results.push(`- ${m[1]?.trim() || "Untitled"}`);
					m = titleRegex.exec(html);
				}
				return {
					content: [
						{
							type: "text" as const,
							text: results.length > 0 ? results.slice(0, 10).join("\n") : "(no results)",
						},
					],
					details: undefined,
				};
			} catch (err) {
				return {
					content: [
						{
							type: "text" as const,
							text: `web_search failed: ${err instanceof Error ? err.message : String(err)}`,
						},
					],
					details: undefined,
				};
			}
		},
		renderCall(args, theme) {
			const query = (args as { query?: string })?.query || "";
			return new Text(
				`${theme.fg("toolTitle", theme.bold("web_search"))} "${truncateToWidth(query, 50, "")}"`,
				0,
				0,
			);
		},
		renderResult(result, _options, _theme, ctx) {
			const text = result.content ? extractTextFromContent(result.content) : "";
			const component = (ctx.lastComponent as Text | undefined) ?? new Text("", 0, 0);
			component.setText(text);
			return component;
		},
	};
}

export function createWebFetchTool(): AgentTool<typeof webFetchSchema> {
	return wrapToolDefinition(createWebFetchToolDefinition());
}

export function createWebSearchTool(): AgentTool<typeof webSearchSchema> {
	return wrapToolDefinition(createWebSearchToolDefinition());
}
