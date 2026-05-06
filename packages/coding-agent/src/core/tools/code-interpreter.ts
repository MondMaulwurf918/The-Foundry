import { randomBytes } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import { Text } from "@mariozechner/pi-tui";
import { spawn } from "child_process";
import { Type } from "typebox";
import type { ToolDefinition } from "../extensions/types.js";
import { wrapToolDefinition } from "./tool-definition-wrapper.js";

const codeInterpreterSchema = Type.Object({
	language: Type.String({ description: "Programming language: python, node, or bash" }),
	code: Type.String({ description: "Code to execute" }),
});

const TIMEOUT_MS = 15000;
const MAX_OUTPUT_BYTES = 50 * 1024;

export function createCodeInterpreterToolDefinition(): ToolDefinition<typeof codeInterpreterSchema, undefined> {
	return {
		name: "code_interpreter",
		label: "code interpreter",
		description: "Execute code in a sandboxed temp directory. Python, node, bash. 15s timeout.",
		promptSnippet: "Execute sandboxed code",
		promptGuidelines: ["Use for quick calculations or testing snippets. Do not use for workspace file operations."],
		parameters: codeInterpreterSchema,
		async execute(_toolCallId, { language, code }: { language: string; code: string }) {
			try {
				const dir = join(tmpdir(), `pi-int-${randomBytes(4).toString("hex")}`);
				await mkdir(dir, { recursive: true });
				let cmd: string;
				let fileName: string;
				const args: string[] = [];
				switch (language.toLowerCase()) {
					case "python":
					case "py":
						fileName = "script.py";
						cmd = "python3";
						break;
					case "node":
					case "javascript":
					case "js":
						fileName = "script.js";
						cmd = "node";
						break;
					case "bash":
					case "sh":
						fileName = "script.sh";
						cmd = process.platform === "win32" ? "bash" : "sh";
						break;
					default:
						return {
							content: [
								{
									type: "text" as const,
									text: `Unsupported language: ${language}. Use python, node, or bash.`,
								},
							],
							details: undefined,
						};
				}
				args.push(fileName);
				await writeFile(join(dir, fileName), code, "utf-8");

				const {
					stdout,
					stderr,
					code: exitCode,
				} = await new Promise<{
					stdout: string;
					stderr: string;
					code: number;
				}>((resolve) => {
					const child = spawn(cmd, args, { cwd: dir, windowsHide: true });
					let stdout = "";
					let stderr = "";
					let killed = false;
					const timer = setTimeout(() => {
						killed = true;
						child.kill("SIGTERM");
						setTimeout(() => child.kill("SIGKILL"), 1000);
					}, TIMEOUT_MS);
					child.stdout?.on("data", (chunk: Buffer) => {
						if (stdout.length < MAX_OUTPUT_BYTES) stdout += chunk.toString();
					});
					child.stderr?.on("data", (chunk: Buffer) => {
						if (stderr.length < MAX_OUTPUT_BYTES) stderr += chunk.toString();
					});
					child.on("close", (code) => {
						clearTimeout(timer);
						resolve({
							stdout,
							stderr: killed ? `${stderr}\n[killed after ${TIMEOUT_MS / 1000}s]` : stderr,
							code: code ?? 1,
						});
					});
					child.on("error", (err) => {
						clearTimeout(timer);
						resolve({ stdout, stderr: err.message, code: 1 });
					});
				});

				try {
					await rm(dir, { recursive: true, force: true });
				} catch {
					/* ignore cleanup errors */
				}

				const output = [stdout.trim(), stderr.trim()].filter(Boolean).join("\n") || "(no output)";
				const text = exitCode !== 0 ? `Exit code ${exitCode}:\n${output}` : output;
				return { content: [{ type: "text" as const, text }], details: undefined };
			} catch (err) {
				return {
					content: [
						{
							type: "text" as const,
							text: `code_interpreter failed: ${err instanceof Error ? err.message : String(err)}`,
						},
					],
					details: undefined,
				};
			}
		},
		renderCall(args, theme) {
			const lang = (args as { language?: string })?.language || "?";
			return new Text(
				`${theme.fg("toolTitle", theme.bold("code_interpreter"))} [${theme.fg("accent", lang)}]`,
				0,
				0,
			);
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

export function createCodeInterpreterTool(): AgentTool<typeof codeInterpreterSchema> {
	return wrapToolDefinition(createCodeInterpreterToolDefinition());
}
