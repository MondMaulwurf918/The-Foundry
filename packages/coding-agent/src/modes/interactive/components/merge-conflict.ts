import type { TUI } from "@mariozechner/pi-tui";
import { Container, Text } from "@mariozechner/pi-tui";
import type { PendingChange } from "../../../core/sandbox-fs.js";
import { theme } from "../theme/theme.js";
import { DynamicBorder } from "./dynamic-border.js";

export class MergeConflictComponent extends Container {
	private handle: { hide(): void };
	private onApplyAnyway: () => void;
	private onDiscard: () => void;

	constructor(tui: TUI, conflicts: PendingChange[], onApplyAnyway: () => void, onDiscard: () => void) {
		super();
		this.onApplyAnyway = onApplyAnyway;
		this.onDiscard = onDiscard;

		this.addChild(new Text(theme.fg("accent", theme.bold("  Merge Conflicts Detected  ")), 0, 0));
		this.addChild(new DynamicBorder((s) => theme.fg("muted", s)));

		if (conflicts.length === 0) {
			this.addChild(new Text("  No conflicts.", 0, 0));
		} else {
			this.addChild(
				new Text(
					`  ${theme.fg("warning", `${conflicts.length} file(s) modified since sandbox was created:`)}`,
					0,
					0,
				),
			);
			this.addChild(new Text("", 0, 0));
			for (const conflict of conflicts.slice(0, 10)) {
				const name = conflict.targetPath.split("/").pop() || conflict.targetPath;
				this.addChild(new Text(`  ${theme.fg("accent", name)}`, 0, 0));
				this.addChild(
					new Text(
						`    ${theme.fg("dim", `${conflict.operation} — original: ${conflict.originalContent?.length ?? 0}B, new: ${conflict.newContent.length}B`)}`,
						0,
						0,
					),
				);
				this.addChild(new Text("", 0, 0));
			}
		}

		const actions = [
			theme.fg("success", "[Y] Apply anyway"),
			"  ",
			theme.fg("error", "[N] Discard"),
			"  ",
			theme.fg("dim", "[Esc] Cancel"),
		].join("");
		this.addChild(new Text(`  ${actions}`, 0, 0));

		this.handle = tui.showOverlay(this, { width: 70, maxHeight: "80%" });
	}

	handleInput(data: string): void {
		if (data === "\x1b") {
			this.handle.hide();
		} else if (data === "n" || data === "N") {
			this.onDiscard();
			this.handle.hide();
		} else if (data === "y" || data === "Y") {
			this.onApplyAnyway();
			this.handle.hide();
		}
	}
}
