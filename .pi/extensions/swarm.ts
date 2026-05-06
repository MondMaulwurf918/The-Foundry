import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { SwarmOrchestrator } from "@mariozechner/pi-coding-agent";
import { Container, Text } from "@mariozechner/pi-tui";

export default function swarmExtension(pi: ExtensionAPI) {
	let orchestrator: SwarmOrchestrator | null = null;

	function getSwarmMode(): boolean {
		return pi.getSettings?.()?.swarmMode ?? false;
	}

	function setSwarmMode(enabled: boolean): void {
		pi.getSettings?.()?.setSwarmMode?.(enabled);
		void pi.session?.reload?.();
	}

	function updateFooter(ctx: { hasUI: boolean; ui: { setStatus(key: string, text: string | undefined): void } }) {
		if (!ctx.hasUI) return;
		if (getSwarmMode()) {
			if (orchestrator) {
				const p = orchestrator.getProgress();
				ctx.ui.setStatus("swarm", `[SWARM] ${p.completed}/${p.total} done ${p.running > 0 ? `(${p.running} active)` : ""}`);
			} else {
				ctx.ui.setStatus("swarm", "[SWARM] idle");
			}
		} else {
			ctx.ui.setStatus("swarm", undefined);
		}
	}

	pi.on("turn_end", (_event, ctx) => updateFooter(ctx));
	pi.on("session_start", (_event, ctx) => updateFooter(ctx));

	// Register /swarm commands
	pi.registerCommand("swarm", {
		description: "Show swarm status. Use /swarm:toggle to enable/disable swarm mode.",
		handler: async (_args, ctx) => {
			if (!getSwarmMode()) {
				ctx.ui.notify("Swarm mode is OFF. Use /swarm:toggle to enable.", "info");
				return;
			}
			if (!orchestrator) {
				ctx.ui.notify("Swarm ready. Describe your task and I will spawn workers.", "info");
				return;
			}
			const progress = orchestrator.getProgress();
			const states = orchestrator.getWorkerStates();
			const lines = [
				`Swarm: ${progress.completed}/${progress.total} done, ${progress.running} running, ${progress.failed} failed`,
			];
			for (const w of states) {
				const task = w.task.length > 80 ? `${w.task.slice(0, 77)}...` : w.task;
				lines.push(`  ${w.name} [${w.status}]: ${task}`);
			}
			ctx.ui.notify(lines.join("\n"), "info");
		},
	});

	pi.registerCommand("swarm:toggle", {
		description: "Toggle swarm mode on/off",
		handler: async (_args, ctx) => {
			const newMode = !getSwarmMode();
			const settings = pi.getSettings?.();
			if (settings?.setSwarmMode) {
				settings.setSwarmMode(newMode);
				await pi.session?.reload?.();
			}
			ctx.ui.notify(`Swarm mode: ${newMode ? "ON — you are now the conductor" : "OFF — solo coding agent"}`, "info");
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
