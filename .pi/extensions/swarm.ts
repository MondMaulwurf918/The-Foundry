import { Type } from "@mariozechner/pi-ai";
import type { ExtensionAPI, ToolDefinition } from "@mariozechner/pi-coding-agent";
import { defineTool, SwarmOrchestrator } from "@mariozechner/pi-coding-agent";

export default function swarmExtension(pi: ExtensionAPI) {
	let orchestrator: SwarmOrchestrator | null = null;

	function getSwarmMode(): boolean {
		return (pi as any).getSettings?.()?.swarmMode ?? false;
	}

	function updateFooter(ctx: { hasUI: boolean; ui: { setStatus: (k: string, t: string | undefined) => void } }) {
		if (!ctx.hasUI) return;
		if (getSwarmMode()) {
			if (orchestrator) {
				const p = orchestrator.getProgress();
				ctx.ui.setStatus("swarm", `[SWARM] ${p.completed}/${p.total} done${p.running > 0 ? ` (${p.running} active)` : ""}`);
			} else {
				ctx.ui.setStatus("swarm", "[SWARM] idle");
			}
		} else {
			ctx.ui.setStatus("swarm", undefined);
		}
	}

	pi.on("turn_end", (_event, ctx) => updateFooter(ctx));
	pi.on("session_start", (_event, ctx) => updateFooter(ctx));

	// Register swarm tools
	const spawnWorkersDef: ToolDefinition<any, any> = defineTool({
		name: "spawn_workers",
		label: "spawn workers",
		description: "Spawn parallel worker agents. Each worker is an independent coding agent running in an isolated sandbox. Workers execute tasks in parallel.",
		parameters: Type.Object({
			workers: Type.Array(Type.Object({
				name: Type.String({ description: "Worker name (e.g., 'Refactor', 'Tests')" }),
				role: Type.String({ description: "Worker role description" }),
				task: Type.String({ description: "Specific task for this worker" }),
			})),
		}),
		async execute(_toolCallId, params, _signal) {
			const workers = (params as { workers: Array<{ name: string; role: string; task: string }> }).workers;
			if (!workers?.length) {
				return { content: [{ type: "text", text: "No workers specified." }], details: undefined };
			}

			if (!orchestrator) {
				orchestrator = new SwarmOrchestrator({ cwd: process.cwd() });
			}

			await orchestrator.init({
				goal: "Swarm task",
				workers: workers.map((w) => ({ name: w.name, role: w.role, task: w.task })),
				mergeStrategy: "auto",
			});

			const states = orchestrator.getWorkerStates();
			for (const state of states) {
				await orchestrator.spawnWorker(state.id, (pi as any).session);
			}

			void orchestrator.start().then(async () => {
				const results = await orchestrator.collectResults();
				updateFooter((pi as any)._ctx);
			});

			return {
				content: [{ type: "text", text: `Swarm started: ${states.length} workers\n${states.map((s) => `  ${s.name}: ${s.task.slice(0, 60)}`).join("\n")}` }],
				details: undefined,
			};
		},
	});

	const checkSwarmDef: ToolDefinition<any, any> = defineTool({
		name: "check_swarm",
		label: "check swarm",
		description: "Check swarm progress. Returns status of all workers.",
		parameters: Type.Object({}),
		async execute() {
			if (!orchestrator) {
				return { content: [{ type: "text", text: "No active swarm." }], details: undefined };
			}
			const p = orchestrator.getProgress();
			const states = orchestrator.getWorkerStates();
			const lines = [`Swarm: ${p.completed}/${p.total} done, ${p.running} running, ${p.failed} failed`];
			for (const w of states) {
				lines.push(`  ${w.name} [${w.status}]: ${w.task.slice(0, 80)}`);
			}
			return { content: [{ type: "text", text: lines.join("\n") }], details: undefined };
		},
	});

	pi.registerTool(spawnWorkersDef);
	pi.registerTool(checkSwarmDef);

	// Register /swarm commands
	pi.registerCommand("swarm", {
		description: "Show swarm status",
		handler: async (_args, ctx) => {
			if (!getSwarmMode()) {
				ctx.ui.notify("Swarm mode is OFF. Use /swarm:toggle to enable.", "info");
				return;
			}
			if (!orchestrator) {
				ctx.ui.notify("Swarm ready. Describe your task and I will spawn workers.", "info");
				return;
			}
			const p = orchestrator.getProgress();
			ctx.ui.notify(`Swarm: ${p.completed}/${p.total} done, ${p.running} running`, "info");
			updateFooter(ctx);
		},
	});

	pi.registerCommand("swarm:toggle", {
		description: "Toggle swarm mode",
		handler: async (_args, ctx) => {
			const current = getSwarmMode();
			const settings = (pi as any).getSettings?.();
			if (settings?.setSwarmMode) {
				settings.setSwarmMode(!current);
				await pi.session?.reload?.();
			}
			ctx.ui.notify(`Swarm mode: ${!current ? "ON" : "OFF"}`, "info");
			updateFooter(ctx);
		},
	});

	pi.on("shutdown", async () => {
		if (orchestrator) {
			await orchestrator.cleanup();
			orchestrator = null;
		}
	});
}
