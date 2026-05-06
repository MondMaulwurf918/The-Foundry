import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { SwarmOrchestrator } from "@mariozechner/pi-coding-agent";
import { Container, Text } from "@mariozechner/pi-tui";

export default function swarmExtension(pi: ExtensionAPI) {
	let orchestrator: SwarmOrchestrator | null = null;

	// Register /swarm commands
	pi.registerCommand("swarm", {
		description: "Show swarm status",
		handler: async (_args, ctx) => {
			const swarmMode = pi.getSettings?.()?.swarmMode;
			if (!swarmMode) {
				ctx.ui.notify("Swarm mode is disabled. Enable it in /settings.", "warning");
				return;
			}
			if (!orchestrator) {
				ctx.ui.notify("No active swarm. Describe your task and I will decompose it into worker tasks.", "info");
				return;
			}
			const progress = orchestrator.getProgress();
			const states = orchestrator.getWorkerStates();
			const lines = [
				`Swarm: ${progress.completed}/${progress.total} done, ${progress.running} running, ${progress.failed} failed`,
			];
			for (const w of states) {
				lines.push(`  ${w.name} [${w.status}]: ${w.task.slice(0, 60)}`);
			}
			ctx.ui.notify(lines.join("\n"), "info");
		},
	});

	// Register command with args support
	pi.registerCommand("swarm:status", {
		description: "Show swarm status",
		handler: async (_args, ctx) => {
			if (!orchestrator) {
				ctx.ui.notify("No active swarm.", "warning");
				return;
			}
			const progress = orchestrator.getProgress();
			ctx.ui.notify(
				`Swarm: ${progress.completed}/${progress.total} done, ${progress.running} running, ${progress.failed} failed`,
				"info",
			);
		},
	});

	// Swarm status widget in the UI
	pi.on("turn_end", (_event, ctx) => {
		if (!orchestrator || !ctx.hasUI) return;
		const progress = orchestrator.getProgress();
		if (progress.running > 0) {
			ctx.ui.notify(
				`Swarm running: ${progress.completed}/${progress.total} done, ${progress.running} active`,
				"info",
			);
		}
	});

	// Cleanup on session shutdown
	pi.on("shutdown", async () => {
		if (orchestrator) {
			await orchestrator.cleanup();
			orchestrator = null;
		}
	});
}
