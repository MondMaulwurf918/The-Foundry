import type { AgentTool } from "@mariozechner/pi-agent-core";
import { Container, Text } from "@mariozechner/pi-tui";
import { type Static, Type } from "typebox";
import type { ToolDefinition, ToolRenderResultOptions } from "../extensions/types.js";
import { wrapToolDefinition } from "./tool-definition-wrapper.js";

const renameSessionSchema = Type.Object({
	name: Type.String({
		description:
			"Short descriptive title for this session (e.g., 'Refactored auth module', 'Fixed login redirect bug')",
	}),
});

export type RenameSessionToolInput = Static<typeof renameSessionSchema>;

export interface RenameSessionOperations {
	setSessionName: (name: string) => void;
	getSessionName: () => string | undefined;
}

export interface RenameSessionToolOptions {
	operations?: RenameSessionOperations;
}

function formatRenameCall(
	args: { name?: string } | undefined,
	theme: typeof import("../../modes/interactive/theme/theme.js").theme,
): string {
	const name = args?.name;
	const title = theme.fg("toolTitle", theme.bold("rename_session"));
	if (!name) {
		return `${title}\n\n${theme.fg("error", "[invalid name arg - expected string]")}`;
	}
	return `${title} ${theme.fg("accent", `"${name}"`)}`;
}

function formatRenameResult(
	result: { name?: string; previousName?: string },
	options: ToolRenderResultOptions,
	theme: typeof import("../../modes/interactive/theme/theme.js").theme,
): string | undefined {
	if (options.isPartial) return undefined;
	if (!result.name) return undefined;
	const prev = result.previousName;
	const renamed = `Session renamed to ${theme.fg("accent", `"${result.name}"`)}`;
	if (prev) {
		return `${renamed} (was ${theme.fg("muted", `"${prev}"`)})`;
	}
	return renamed;
}

export function createRenameSessionToolDefinition(
	options?: RenameSessionToolOptions,
): ToolDefinition<typeof renameSessionSchema, undefined> {
	const ops = options?.operations;

	return {
		name: "rename_session",
		label: "rename session",
		description:
			"Set a short descriptive title for the current session. Call this after understanding what the user wants to accomplish, to help identify the session later in the session list.",
		promptSnippet: "Rename the current session",
		promptGuidelines: [
			"Call rename_session after the first user message or once you understand the task to give the session a meaningful title",
		],
		parameters: renameSessionSchema,
		async execute(_toolCallId, { name }: { name: string }) {
			if (!ops) {
				return {
					content: [{ type: "text" as const, text: "Session rename not available (no operations provided)" }],
					details: undefined,
				};
			}
			const previousName = ops.getSessionName();
			ops.setSessionName(name);
			return {
				content: [
					{
						type: "text" as const,
						text: previousName
							? `Session renamed to "${name}" (was "${previousName}")`
							: `Session renamed to "${name}"`,
					},
				],
				details: undefined,
			};
		},
		renderCall(args, theme) {
			const renderArgs = args as { name?: string } | undefined;
			return new Text(formatRenameCall(renderArgs, theme), 0, 0);
		},
		renderResult(result, options, theme, _context) {
			const output = formatRenameResult(result as { name?: string; previousName?: string }, options, theme);
			if (!output) {
				const container = new Container();
				container.clear();
				return container;
			}
			return new Text(output, 0, 0);
		},
	};
}

export function createRenameSessionTool(options?: RenameSessionToolOptions): AgentTool<typeof renameSessionSchema> {
	return wrapToolDefinition(createRenameSessionToolDefinition(options));
}
