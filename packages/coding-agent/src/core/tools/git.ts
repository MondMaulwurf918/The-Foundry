import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { TextContent } from "@mariozechner/pi-ai";
import { Text, truncateToWidth } from "@mariozechner/pi-tui";
import { spawn } from "child_process";
import { type Static, Type } from "typebox";
import type { ToolDefinition } from "../extensions/types.js";
import { wrapToolDefinition } from "./tool-definition-wrapper.js";
import { type TruncationResult, truncateTail } from "./truncate.js";

function runGit(
	cwd: string,
	args: string[],
	timeoutMs = 15000,
): Promise<{ stdout: string; stderr: string; code: number }> {
	return new Promise((resolve) => {
		const child = spawn("git", args, { cwd, windowsHide: true });
		let stdout = "";
		let stderr = "";

		const timer = setTimeout(() => {
			child.kill("SIGTERM");
			setTimeout(() => child.kill("SIGKILL"), 1000);
		}, timeoutMs);

		child.stdout?.on("data", (chunk: Buffer) => {
			stdout += chunk.toString();
		});
		child.stderr?.on("data", (chunk: Buffer) => {
			stderr += chunk.toString();
		});
		child.on("close", (code) => {
			clearTimeout(timer);
			resolve({ stdout, stderr, code: code ?? 1 });
		});
		child.on("error", () => {
			clearTimeout(timer);
			resolve({ stdout, stderr, code: 1 });
		});
	});
}

function formatTruncated(output: string, truncated: TruncationResult): string {
	if (!truncated.truncated) return output || "(empty)";
	return `${truncated.content}\n\n[Truncated: ${truncated.totalBytes} bytes total, showing ${truncated.outputBytes} bytes]`;
}

function extractText(content: Array<{ type: string; text?: string }>): string {
	return content
		.filter((c): c is TextContent => c.type === "text")
		.map((c) => c.text)
		.join("\n");
}

// ============================================================================
// git_diff
// ============================================================================

const gitDiffSchema = Type.Object({
	staged: Type.Optional(Type.Boolean({ description: "Show staged changes only (git diff --staged)" })),
	path: Type.Optional(Type.String({ description: "Limit diff to a specific file path" })),
});

export type GitDiffToolInput = Static<typeof gitDiffSchema>;

function formatGitDiff(
	args: { staged?: boolean; path?: string } | undefined,
	theme: typeof import("../../modes/interactive/theme/theme.js").theme,
): string {
	const flags: string[] = [];
	if (args?.staged) flags.push("--staged");
	if (args?.path) flags.push(args.path);
	const desc = flags.length > 0 ? ` (${flags.join(" ")})` : "";
	return `${theme.fg("toolTitle", theme.bold("git_diff"))}${desc ? theme.fg("muted", desc) : ""}`;
}

export function createGitDiffToolDefinition(cwd: string): ToolDefinition<typeof gitDiffSchema, undefined> {
	return {
		name: "git_diff",
		label: "git diff",
		description:
			"Show git diff of working tree changes. Use staged=true for staged changes. Use path to limit to a file.",
		promptSnippet: "Show working tree diff",
		promptGuidelines: ["Use git_diff to review current changes before committing."],
		parameters: gitDiffSchema,
		async execute(_toolCallId, { staged, path }: { staged?: boolean; path?: string }) {
			const args = ["diff", "--no-color"];
			if (staged) args.push("--staged");
			if (path) args.push("--", path);
			const { stdout, stderr, code } = await runGit(cwd, args);
			const output = (stdout || stderr).trim() || "(empty)";
			const truncated = truncateTail(output, { maxLines: 2000, maxBytes: 50 * 1024 });
			const text = code !== 0 ? `git diff failed:\n${truncated.content}` : formatTruncated(output, truncated);
			return {
				content: [{ type: "text" as const, text }],
				details: undefined,
			};
		},
		renderCall(args, theme) {
			return new Text(formatGitDiff(args as { staged?: boolean; path?: string } | undefined, theme), 0, 0);
		},
		renderResult(result, _options, _theme, context) {
			const text = result.content ? extractText(result.content) : "";
			const component = (context.lastComponent as Text | undefined) ?? new Text("", 0, 0);
			component.setText(text);
			return component;
		},
	};
}

// ============================================================================
// git_commit
// ============================================================================

const gitCommitSchema = Type.Object({
	message: Type.String({ description: "Commit message" }),
	files: Type.Optional(
		Type.Array(Type.String(), {
			description: "Specific files to commit (omit to commit all tracked changes)",
		}),
	),
});

export type GitCommitToolInput = Static<typeof gitCommitSchema>;

export interface GitCommitDetails {
	hash?: string;
	filesCommitted: string[];
}

function formatGitCommitCall(
	args: { message?: string; files?: string[] } | undefined,
	theme: typeof import("../../modes/interactive/theme/theme.js").theme,
): string {
	const msg = args?.message ? truncateToWidth(args.message, 80, "") : "(no message)";
	const files = args?.files?.length ? ` (${args.files.length} files)` : " (all)";
	return `${theme.fg("toolTitle", theme.bold("git_commit"))} ${theme.fg("accent", `"${msg}"`)}${theme.fg("muted", files)}`;
}

export function createGitCommitToolDefinition(cwd: string): ToolDefinition<typeof gitCommitSchema, GitCommitDetails> {
	return {
		name: "git_commit",
		label: "git commit",
		description: "Stage and commit changes with a message. Omit files to commit all tracked changes.",
		promptSnippet: "Commit changes to git",
		promptGuidelines: [
			"Use conventional commit format (feat:, fix:, chore:, etc.) for commit messages.",
			"Run git_diff first to review what will be committed.",
		],
		parameters: gitCommitSchema,
		async execute(_toolCallId, { message, files }: { message: string; files?: string[] }) {
			const details: GitCommitDetails = { filesCommitted: files || [] };
			try {
				if (files && files.length > 0) {
					await runGit(cwd, ["add", ...files]);
				} else {
					await runGit(cwd, ["add", "-A"]);
				}
				const { stdout, stderr, code } = await runGit(cwd, ["commit", "-m", message]);
				const hashMatch = (stdout || "").match(/\[[\w-]+ ([a-f0-9]+)\]/);
				if (hashMatch) details.hash = hashMatch[1];
				return {
					content: [
						{
							type: "text" as const,
							text:
								code !== 0
									? `git commit failed:\n${(stdout || stderr).trim()}`
									: `Committed${details.hash ? ` ${details.hash.slice(0, 7)}` : ""}: "${message}"`,
						},
					],
					details,
				};
			} catch {
				return {
					content: [{ type: "text" as const, text: "git commit failed: unable to run git" }],
					details,
				};
			}
		},
		renderCall(args, theme) {
			return new Text(formatGitCommitCall(args as { message?: string; files?: string[] } | undefined, theme), 0, 0);
		},
		renderResult(result, _options, _theme, context) {
			const text = result.content ? extractText(result.content) : "";
			const component = (context.lastComponent as Text | undefined) ?? new Text("", 0, 0);
			component.setText(text);
			return component;
		},
	};
}

// ============================================================================
// git_branch
// ============================================================================

const gitBranchSchema = Type.Object({
	operation: Type.Union([Type.Literal("list"), Type.Literal("create"), Type.Literal("switch")], {
		description: "Operation: list, create, or switch",
	}),
	name: Type.Optional(Type.String({ description: "Branch name (required for create and switch)" })),
});

export type GitBranchToolInput = Static<typeof gitBranchSchema>;

function formatGitBranchCall(
	args: { operation?: string; name?: string } | undefined,
	theme: typeof import("../../modes/interactive/theme/theme.js").theme,
): string {
	const op = args?.operation || "?";
	const name = args?.name ? ` ${args.name}` : "";
	return `${theme.fg("toolTitle", theme.bold("git_branch"))} ${theme.fg("accent", op)}${theme.fg("muted", name)}`;
}

export function createGitBranchToolDefinition(cwd: string): ToolDefinition<typeof gitBranchSchema, undefined> {
	return {
		name: "git_branch",
		label: "git branch",
		description:
			"List, create, or switch git branches. Use 'list' to see all branches, 'create' to make a new one, 'switch' to change branches.",
		promptSnippet: "Manage git branches",
		promptGuidelines: ["Use git_branch to create feature branches before starting work."],
		parameters: gitBranchSchema,
		async execute(_toolCallId, { operation, name }: { operation: string; name?: string }) {
			let args: string[];
			switch (operation) {
				case "list":
					args = ["branch", "--no-color"];
					break;
				case "create":
					if (!name) {
						return {
							content: [
								{
									type: "text" as const,
									text: "git_branch create: name is required",
								},
							],
							details: undefined,
						};
					}
					args = ["checkout", "-b", name];
					break;
				case "switch":
					if (!name) {
						return {
							content: [
								{
									type: "text" as const,
									text: "git_branch switch: name is required",
								},
							],
							details: undefined,
						};
					}
					args = ["checkout", name];
					break;
				default:
					return {
						content: [
							{
								type: "text" as const,
								text: `Unknown operation: ${operation}`,
							},
						],
						details: undefined,
					};
			}
			const { stdout, stderr, code } = await runGit(cwd, args);
			const output = (stdout || stderr).trim() || "(no output)";
			const truncated = truncateTail(output, { maxLines: 2000, maxBytes: 50 * 1024 });
			return {
				content: [
					{
						type: "text" as const,
						text: code !== 0 ? `git branch failed:\n${truncated.content}` : truncated.content,
					},
				],
				details: undefined,
			};
		},
		renderCall(args, theme) {
			return new Text(formatGitBranchCall(args as { operation?: string; name?: string } | undefined, theme), 0, 0);
		},
		renderResult(result, _options, _theme, context) {
			const text = result.content ? extractText(result.content) : "";
			const component = (context.lastComponent as Text | undefined) ?? new Text("", 0, 0);
			component.setText(text);
			return component;
		},
	};
}

// ============================================================================
// Factory functions (AgentTool wrappers)
// ============================================================================

export function createGitDiffTool(cwd: string): AgentTool<typeof gitDiffSchema> {
	return wrapToolDefinition(createGitDiffToolDefinition(cwd));
}

export function createGitCommitTool(cwd: string): AgentTool<typeof gitCommitSchema> {
	return wrapToolDefinition(createGitCommitToolDefinition(cwd));
}

export function createGitBranchTool(cwd: string): AgentTool<typeof gitBranchSchema> {
	return wrapToolDefinition(createGitBranchToolDefinition(cwd));
}
