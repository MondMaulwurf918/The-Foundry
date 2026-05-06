import type { TUI } from "@mariozechner/pi-tui";
import { Container, Text } from "@mariozechner/pi-tui";
import type { AgentSession } from "../../../core/agent-session.js";
import { theme } from "../theme/theme.js";
import { DynamicBorder } from "./dynamic-border.js";

function formatTokens(count: number): string {
	if (count < 1000) return count.toString();
	if (count < 10000) return `${(count / 1000).toFixed(1)}k`;
	return `${Math.round(count / 1000)}k`;
}

export class ContextInspectorComponent extends Container {
	private handle: { hide(): void };
	private onClose: () => void;

	constructor(
		tui: TUI,
		private session: AgentSession,
		onClose: () => void,
	) {
		super();
		this.onClose = onClose;

		this.handle = tui.showOverlay(this, { width: 50, maxHeight: "50%" });
		this.buildContent();
	}

	handleInput(data: string): void {
		// Escape closes the inspector
		if (data === "\x1b") {
			this.close();
			return;
		}
		// Any other key also closes (any key dismiss)
		this.close();
	}

	private buildContent(): void {
		this.clear();

		const title = theme.fg("accent", theme.bold("  Context Inspector  "));
		this.addChild(new Text(title, 0, 0));
		this.addChild(new DynamicBorder((s) => theme.fg("muted", s)));

		// Token usage
		let totalInput = 0;
		let totalOutput = 0;
		let totalCacheRead = 0;
		let totalCacheWrite = 0;

		for (const entry of this.session.sessionManager.getEntries()) {
			if (entry.type === "message" && entry.message.role === "assistant") {
				totalInput += entry.message.usage.input || 0;
				totalOutput += entry.message.usage.output || 0;
				totalCacheRead += entry.message.usage.cacheRead || 0;
				totalCacheWrite += entry.message.usage.cacheWrite || 0;
			}
		}

		const contextWindow = this.session.model?.contextWindow ?? 0;
		const contextPct = contextWindow > 0 ? Math.round(((totalInput + totalOutput) / contextWindow) * 100) : 0;
		const barWidth = 30;
		const filled = Math.min(barWidth, Math.round((contextPct / 100) * barWidth));
		const bar = `${theme.fg("accent", "█".repeat(filled))}${theme.fg("dim", "░".repeat(barWidth - filled))}`;

		this.addChild(
			new Text(
				`  ${theme.fg("dim", "Total:")}    ${bar} ${contextPct}% (${formatTokens(totalInput + totalOutput)} / ${formatTokens(contextWindow)})`,
				0,
				0,
			),
		);
		this.addChild(
			new Text(
				`  ${theme.fg("dim", "Input:")}    ${formatTokens(totalInput)}  Output: ${formatTokens(totalOutput)}`,
				0,
				0,
			),
		);

		if (totalCacheRead > 0 || totalCacheWrite > 0) {
			this.addChild(
				new Text(
					`  ${theme.fg("dim", "Cache:")}    read ${formatTokens(totalCacheRead)}  write ${formatTokens(totalCacheWrite)}`,
					0,
					0,
				),
			);
		}

		this.addChild(new Text("", 0, 0));

		// Active tools
		const tools = this.session.getActiveToolNames();
		this.addChild(new Text(`  ${theme.fg("dim", "Tools:")}    ${tools.join(", ")}`, 0, 0));
		this.addChild(new Text("", 0, 0));

		// Model info
		const model = this.session.model;
		if (model) {
			this.addChild(new Text(`  ${theme.fg("dim", "Model:")}    ${model.provider}/${model.id}`, 0, 0));
			this.addChild(new Text("", 0, 0));
		}

		// Message count
		const entries = this.session.sessionManager.getEntries();
		const messageCount = entries.filter((e) => e.type === "message").length;
		this.addChild(new Text(`  ${theme.fg("dim", "Messages:")} ${messageCount}  (${entries.length} entries)`, 0, 0));

		// Safety enforcer summary
		const enforcer = this.session.safetyEnforcer;
		if (enforcer) {
			const summary = enforcer.getSummary();
			this.addChild(new Text("", 0, 0));
			this.addChild(
				new Text(
					`  ${theme.fg("dim", "Safety:")}   auto:${summary.autoAllow} approval:${summary.approval} blocked:${summary.blocked} dirty:${summary.mutatedFiles}`,
					0,
					0,
				),
			);
		}

		// Session path
		const sessionFile = this.session.sessionFile;
		if (sessionFile) {
			this.addChild(new Text(`  ${theme.fg("dim", "Session:")}  ${sessionFile}`, 0, 0));
		}

		this.addChild(new Text("", 0, 0));
		this.addChild(new Text(`  ${theme.fg("muted", "Press Ctrl+I to close")}`, 0, 0));
	}

	close(): void {
		this.handle.hide();
		this.onClose();
	}
}
