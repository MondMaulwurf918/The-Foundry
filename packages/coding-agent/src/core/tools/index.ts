export {
	type BashOperations,
	type BashSpawnContext,
	type BashSpawnHook,
	type BashToolDetails,
	type BashToolInput,
	type BashToolOptions,
	createBashTool,
	createBashToolDefinition,
	createLocalBashOperations,
} from "./bash.js";
export {
	createCodeInterpreterTool,
	createCodeInterpreterToolDefinition,
} from "./code-interpreter.js";
export {
	createEditTool,
	createEditToolDefinition,
	type EditOperations,
	type EditToolDetails,
	type EditToolInput,
	type EditToolOptions,
} from "./edit.js";
export { withFileMutationQueue } from "./file-mutation-queue.js";
export {
	createFindTool,
	createFindToolDefinition,
	type FindOperations,
	type FindToolDetails,
	type FindToolInput,
	type FindToolOptions,
} from "./find.js";
export {
	createGitBranchTool,
	createGitBranchToolDefinition,
	createGitCommitTool,
	createGitCommitToolDefinition,
	createGitDiffTool,
	createGitDiffToolDefinition,
	type GitBranchToolInput,
	type GitCommitDetails,
	type GitCommitToolInput,
	type GitDiffToolInput,
} from "./git.js";
export {
	createGrepTool,
	createGrepToolDefinition,
	type GrepOperations,
	type GrepToolDetails,
	type GrepToolInput,
	type GrepToolOptions,
} from "./grep.js";
export {
	createLsTool,
	createLsToolDefinition,
	type LsOperations,
	type LsToolDetails,
	type LsToolInput,
	type LsToolOptions,
} from "./ls.js";
export {
	createReadTool,
	createReadToolDefinition,
	type ReadOperations,
	type ReadToolDetails,
	type ReadToolInput,
	type ReadToolOptions,
} from "./read.js";
export {
	createRenameSessionTool,
	createRenameSessionToolDefinition,
	type RenameSessionOperations,
	type RenameSessionToolInput,
	type RenameSessionToolOptions,
} from "./rename-session.js";
export {
	createScreenshotTool,
	createScreenshotToolDefinition,
} from "./screenshot.js";
export {
	DEFAULT_MAX_BYTES,
	DEFAULT_MAX_LINES,
	formatSize,
	type TruncationOptions,
	type TruncationResult,
	truncateHead,
	truncateLine,
	truncateTail,
} from "./truncate.js";
export {
	createWebFetchTool,
	createWebFetchToolDefinition,
	createWebSearchTool,
	createWebSearchToolDefinition,
	type WebFetchToolInput,
	type WebSearchToolInput,
} from "./web.js";
export {
	createWriteTool,
	createWriteToolDefinition,
	type WriteOperations,
	type WriteToolInput,
	type WriteToolOptions,
} from "./write.js";

import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { ToolDefinition } from "../extensions/types.js";
import { type BashToolOptions, createBashTool, createBashToolDefinition } from "./bash.js";
import { createCodeInterpreterTool, createCodeInterpreterToolDefinition } from "./code-interpreter.js";
import { createEditTool, createEditToolDefinition, type EditToolOptions } from "./edit.js";
import { createFindTool, createFindToolDefinition, type FindToolOptions } from "./find.js";
import {
	createGitBranchTool,
	createGitBranchToolDefinition,
	createGitCommitTool,
	createGitCommitToolDefinition,
	createGitDiffTool,
	createGitDiffToolDefinition,
} from "./git.js";
import { createGrepTool, createGrepToolDefinition, type GrepToolOptions } from "./grep.js";
import { createLsTool, createLsToolDefinition, type LsToolOptions } from "./ls.js";
import { createReadTool, createReadToolDefinition, type ReadToolOptions } from "./read.js";
import {
	createRenameSessionTool,
	createRenameSessionToolDefinition,
	type RenameSessionToolOptions,
} from "./rename-session.js";
import { createScreenshotTool, createScreenshotToolDefinition } from "./screenshot.js";
import {
	createWebFetchTool,
	createWebFetchToolDefinition,
	createWebSearchTool,
	createWebSearchToolDefinition,
} from "./web.js";
import { createWriteTool, createWriteToolDefinition, type WriteToolOptions } from "./write.js";

export type Tool = AgentTool<any>;
export type ToolDef = ToolDefinition<any, any>;
export type ToolName =
	| "read"
	| "bash"
	| "edit"
	| "write"
	| "grep"
	| "find"
	| "ls"
	| "rename_session"
	| "git_diff"
	| "git_commit"
	| "git_branch"
	| "web_fetch"
	| "web_search"
	| "code_interpreter"
	| "screenshot";
export const allToolNames: Set<ToolName> = new Set([
	"read",
	"bash",
	"edit",
	"write",
	"grep",
	"find",
	"ls",
	"rename_session",
	"git_diff",
	"git_commit",
	"git_branch",
	"web_fetch",
	"web_search",
	"code_interpreter",
	"screenshot",
]);

export interface ToolsOptions {
	read?: ReadToolOptions;
	bash?: BashToolOptions;
	write?: WriteToolOptions;
	edit?: EditToolOptions;
	grep?: GrepToolOptions;
	find?: FindToolOptions;
	ls?: LsToolOptions;
	renameSession?: RenameSessionToolOptions;
}

export function createToolDefinition(toolName: ToolName, cwd: string, options?: ToolsOptions): ToolDef {
	switch (toolName) {
		case "read":
			return createReadToolDefinition(cwd, options?.read);
		case "bash":
			return createBashToolDefinition(cwd, options?.bash);
		case "edit":
			return createEditToolDefinition(cwd, options?.edit);
		case "write":
			return createWriteToolDefinition(cwd, options?.write);
		case "grep":
			return createGrepToolDefinition(cwd, options?.grep);
		case "find":
			return createFindToolDefinition(cwd, options?.find);
		case "ls":
			return createLsToolDefinition(cwd, options?.ls);
		case "rename_session":
			return createRenameSessionToolDefinition(options?.renameSession);
		case "git_diff":
			return createGitDiffToolDefinition(cwd);
		case "git_commit":
			return createGitCommitToolDefinition(cwd);
		case "git_branch":
			return createGitBranchToolDefinition(cwd);
		case "web_fetch":
			return createWebFetchToolDefinition();
		case "web_search":
			return createWebSearchToolDefinition();
		case "code_interpreter":
			return createCodeInterpreterToolDefinition();
		case "screenshot":
			return createScreenshotToolDefinition();
		default:
			throw new Error(`Unknown tool name: ${toolName}`);
	}
}

export function createTool(toolName: ToolName, cwd: string, options?: ToolsOptions): Tool {
	switch (toolName) {
		case "read":
			return createReadTool(cwd, options?.read);
		case "bash":
			return createBashTool(cwd, options?.bash);
		case "edit":
			return createEditTool(cwd, options?.edit);
		case "write":
			return createWriteTool(cwd, options?.write);
		case "grep":
			return createGrepTool(cwd, options?.grep);
		case "find":
			return createFindTool(cwd, options?.find);
		case "ls":
			return createLsTool(cwd, options?.ls);
		case "rename_session":
			return createRenameSessionTool(options?.renameSession);
		case "git_diff":
			return createGitDiffTool(cwd);
		case "git_commit":
			return createGitCommitTool(cwd);
		case "git_branch":
			return createGitBranchTool(cwd);
		case "web_fetch":
			return createWebFetchTool();
		case "web_search":
			return createWebSearchTool();
		case "code_interpreter":
			return createCodeInterpreterTool();
		case "screenshot":
			return createScreenshotTool();
		default:
			throw new Error(`Unknown tool name: ${toolName}`);
	}
}

export function createCodingToolDefinitions(cwd: string, options?: ToolsOptions): ToolDef[] {
	return [
		createReadToolDefinition(cwd, options?.read),
		createBashToolDefinition(cwd, options?.bash),
		createEditToolDefinition(cwd, options?.edit),
		createWriteToolDefinition(cwd, options?.write),
	];
}

export function createReadOnlyToolDefinitions(cwd: string, options?: ToolsOptions): ToolDef[] {
	return [
		createReadToolDefinition(cwd, options?.read),
		createGrepToolDefinition(cwd, options?.grep),
		createFindToolDefinition(cwd, options?.find),
		createLsToolDefinition(cwd, options?.ls),
	];
}

export function createAllToolDefinitions(cwd: string, options?: ToolsOptions): Record<ToolName, ToolDef> {
	return {
		read: createReadToolDefinition(cwd, options?.read),
		bash: createBashToolDefinition(cwd, options?.bash),
		edit: createEditToolDefinition(cwd, options?.edit),
		write: createWriteToolDefinition(cwd, options?.write),
		grep: createGrepToolDefinition(cwd, options?.grep),
		find: createFindToolDefinition(cwd, options?.find),
		ls: createLsToolDefinition(cwd, options?.ls),
		rename_session: createRenameSessionToolDefinition(options?.renameSession),
		git_diff: createGitDiffToolDefinition(cwd),
		git_commit: createGitCommitToolDefinition(cwd),
		git_branch: createGitBranchToolDefinition(cwd),
		web_fetch: createWebFetchToolDefinition(),
		web_search: createWebSearchToolDefinition(),
		code_interpreter: createCodeInterpreterToolDefinition(),
		screenshot: createScreenshotToolDefinition(),
	};
}

export function createCodingTools(cwd: string, options?: ToolsOptions): Tool[] {
	return [
		createReadTool(cwd, options?.read),
		createBashTool(cwd, options?.bash),
		createEditTool(cwd, options?.edit),
		createWriteTool(cwd, options?.write),
	];
}

export function createReadOnlyTools(cwd: string, options?: ToolsOptions): Tool[] {
	return [
		createReadTool(cwd, options?.read),
		createGrepTool(cwd, options?.grep),
		createFindTool(cwd, options?.find),
		createLsTool(cwd, options?.ls),
	];
}

export function createAllTools(cwd: string, options?: ToolsOptions): Record<ToolName, Tool> {
	return {
		read: createReadTool(cwd, options?.read),
		bash: createBashTool(cwd, options?.bash),
		edit: createEditTool(cwd, options?.edit),
		write: createWriteTool(cwd, options?.write),
		grep: createGrepTool(cwd, options?.grep),
		find: createFindTool(cwd, options?.find),
		ls: createLsTool(cwd, options?.ls),
		rename_session: createRenameSessionTool(options?.renameSession),
		git_diff: createGitDiffTool(cwd),
		git_commit: createGitCommitTool(cwd),
		git_branch: createGitBranchTool(cwd),
		web_fetch: createWebFetchTool(),
		web_search: createWebSearchTool(),
		code_interpreter: createCodeInterpreterTool(),
		screenshot: createScreenshotTool(),
	};
}
