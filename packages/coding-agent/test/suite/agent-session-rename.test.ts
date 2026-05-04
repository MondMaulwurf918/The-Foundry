import type { AgentTool } from "@mariozechner/pi-agent-core";
import { fauxAssistantMessage, fauxToolCall } from "@mariozechner/pi-ai";
import { Type } from "typebox";
import { afterEach, describe, expect, it } from "vitest";
import { createHarness, type Harness } from "./harness.js";

describe("AgentSession rename_session tool", () => {
	const harnesses: Harness[] = [];

	afterEach(() => {
		while (harnesses.length > 0) {
			try {
				harnesses.pop()?.cleanup();
			} catch {
				// Windows EPERM on rmSync is a platform limitation, not a test failure
			}
		}
	});

	/** Mutable ref so the tool can be created before the harness. */
	function createRenameTool(harnessRef: { current: Harness | null }): AgentTool {
		return {
			name: "rename_session",
			label: "rename session",
			description:
				"Set a short descriptive title for the current session. Call this after understanding what the user wants to accomplish.",
			parameters: Type.Object({ name: Type.String() }),
			execute: async (_toolCallId, params) => {
				const harness = harnessRef.current!;
				const name = typeof params === "object" && params !== null && "name" in params ? String(params.name) : "";
				const previousName = harness.sessionManager.getSessionName();
				harness.session.setSessionName(name);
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
		};
	}

	it("sets session name when model calls rename_session", async () => {
		const ref = { current: null as Harness | null };
		const harness = await createHarness({ tools: [createRenameTool(ref)] });
		ref.current = harness;
		harnesses.push(harness);

		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("rename_session", { name: "Refactored auth module" }), {
				stopReason: "toolUse",
			}),
			fauxAssistantMessage("Session renamed! Let's start refactoring."),
		]);

		await harness.session.prompt("Help me refactor the auth module");

		expect(harness.sessionManager.getSessionName()).toBe("Refactored auth module");
		expect(harness.session.messages.map((m) => m.role)).toEqual(["user", "assistant", "toolResult", "assistant"]);
	});

	it("overwrites existing session name", async () => {
		const ref = { current: null as Harness | null };
		const harness = await createHarness({ tools: [createRenameTool(ref)] });
		ref.current = harness;
		harnesses.push(harness);

		harness.session.setSessionName("Old name");

		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("rename_session", { name: "Fixed login redirect bug" }), {
				stopReason: "toolUse",
			}),
			fauxAssistantMessage("I found the redirect issue."),
		]);

		await harness.session.prompt("Fix the login redirect bug");

		expect(harness.sessionManager.getSessionName()).toBe("Fixed login redirect bug");
	});

	it("session name persists in session_info event", async () => {
		const ref = { current: null as Harness | null };
		const harness = await createHarness({ tools: [createRenameTool(ref)] });
		ref.current = harness;
		harnesses.push(harness);

		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("rename_session", { name: "Added user avatar upload" }), {
				stopReason: "toolUse",
			}),
			fauxAssistantMessage("Avatar upload working."),
		]);

		await harness.session.prompt("Add user avatar upload");

		const infoEvents = harness.eventsOfType("session_info_changed");
		expect(infoEvents.length).toBe(1);
		expect(infoEvents[0]!.name).toBe("Added user avatar upload");
	});

	it("rename_session tool result contains the new name", async () => {
		const ref = { current: null as Harness | null };
		const harness = await createHarness({ tools: [createRenameTool(ref)] });
		ref.current = harness;
		harnesses.push(harness);

		harness.setResponses([
			fauxAssistantMessage(fauxToolCall("rename_session", { name: "Setup CI pipeline" }), {
				stopReason: "toolUse",
			}),
			fauxAssistantMessage("CI configured."),
		]);

		await harness.session.prompt("Setup CI pipeline");

		const toolResult = harness.session.messages.find((m) => m.role === "toolResult");
		expect(toolResult).toBeDefined();
		const content = toolResult!.content;
		expect(content).toBeDefined();
		if (Array.isArray(content)) {
			const textPart = content.find((p): p is { type: "text"; text: string } => p.type === "text");
			expect(textPart?.text).toContain("Setup CI pipeline");
		}
	});
});
