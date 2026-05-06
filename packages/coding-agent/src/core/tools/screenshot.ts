import type { AgentTool } from "@mariozechner/pi-agent-core";
import { Text } from "@mariozechner/pi-tui";
import { Type } from "typebox";
import type { ToolDefinition } from "../extensions/types.js";
import { wrapToolDefinition } from "./tool-definition-wrapper.js";

const screenshotSchema = Type.Object({});

export function createScreenshotToolDefinition(): ToolDefinition<typeof screenshotSchema, undefined> {
	return {
		name: "screenshot",
		label: "screenshot",
		description: "Capture a screenshot from clipboard for visual context.",
		promptSnippet: "Capture screenshot",
		promptGuidelines: [],
		parameters: screenshotSchema,
		async execute() {
			try {
				const { readClipboardImage } = await import("../../utils/clipboard-image.js");
				const image = await readClipboardImage();
				if (!image)
					return { content: [{ type: "text" as const, text: "No image in clipboard" }], details: undefined };
				return {
					content: [{ type: "text" as const, text: `Screenshot: ${image.bytes.length} bytes, ${image.mimeType}` }],
					details: undefined,
				};
			} catch (err) {
				return {
					content: [
						{ type: "text" as const, text: `Failed: ${err instanceof Error ? err.message : String(err)}` },
					],
					details: undefined,
				};
			}
		},
		renderCall(_args, theme) {
			return new Text(`${theme.fg("toolTitle", theme.bold("screenshot"))}`, 0, 0);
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

export function createScreenshotTool(): AgentTool<typeof screenshotSchema> {
	return wrapToolDefinition(createScreenshotToolDefinition());
}
