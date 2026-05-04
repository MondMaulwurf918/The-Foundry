import type { Focusable, OverlayHandle, TUI } from "@mariozechner/pi-tui";
import { Container, fuzzyFilter, Input, Text } from "@mariozechner/pi-tui";
import { theme } from "../theme/theme.js";
import { DynamicBorder } from "./dynamic-border.js";

export interface CommandPaletteItem {
	id: string;
	label: string;
	description: string;
	handler: () => void;
}

export interface CommandPaletteOptions {
	title?: string;
}

/**
 * Overlay for fuzzy-searching and executing commands.
 * Uses Input for text entry and renders a filtered list.
 * Implements handleInput for real-time filtering.
 */
export class CommandPaletteComponent extends Container implements Focusable {
	private input: Input;
	private listContainer: Container;
	private items: CommandPaletteItem[] = [];
	private filtered: CommandPaletteItem[] = [];
	private selectedIndex = 0;
	private onClose: () => void;
	private handle: OverlayHandle;

	private _focused = false;
	get focused(): boolean {
		return this._focused;
	}
	set focused(value: boolean) {
		this._focused = value;
		this.input.focused = value;
	}

	constructor(tui: TUI, items: CommandPaletteItem[], onClose: () => void, options: CommandPaletteOptions = {}) {
		super();
		this.items = items;
		this.filtered = [...items];
		this.onClose = onClose;

		this.input = new Input();
		this.input.onSubmit = () => {
			if (this.filtered.length > 0 && this.selectedIndex < this.filtered.length) {
				this.filtered[this.selectedIndex]?.handler();
				this.close();
			}
		};

		const title = options.title || "Command Palette";
		this.addChild(new Text(theme.fg("accent", theme.bold(`  ${title}  `)), 0, 0));
		this.addChild(new DynamicBorder((s) => theme.fg("muted", s)));
		this.addChild(this.input);
		this.listContainer = new Container();
		this.addChild(this.listContainer);
		this.addChild(new Text(`  ${theme.fg("muted", "Type to filter, Enter to select, Esc to close")}`, 0, 0));

		this.rebuildList();

		this.handle = tui.showOverlay(this, { width: 60, maxHeight: "50%" });
		tui.setFocus(this);
		tui.requestRender();
	}

	handleInput(data: string): void {
		// Check for escape
		if (data === "\x1b") {
			this.close();
			return;
		}

		// Handle up/down for navigation
		if (data === "\x1b[A") {
			// Up arrow
			if (this.selectedIndex > 0) this.selectedIndex--;
			this.rebuildList();
			return;
		}
		if (data === "\x1b[B") {
			// Down arrow
			if (this.selectedIndex < this.filtered.length - 1) this.selectedIndex++;
			this.rebuildList();
			return;
		}

		// Delegate to Input for text handling
		this.input.handleInput(data);
		this.filterModels(this.input.getValue());
	}

	private filterModels(query: string): void {
		if (query.length === 0) {
			this.filtered = [...this.items];
		} else {
			this.filtered = fuzzyFilter(this.items, query, (item) => `${item.label} ${item.description}`);
		}
		this.selectedIndex = 0;
		this.rebuildList();
	}

	private rebuildList(): void {
		this.listContainer.clear();
		const maxVisible = 15;
		const start = Math.max(0, this.selectedIndex - 5);
		const end = Math.min(this.filtered.length, start + maxVisible);

		if (this.filtered.length === 0) {
			this.listContainer.addChild(new Text(`  ${theme.fg("muted", "No matching commands")}`, 0, 0));
			return;
		}

		for (let i = start; i < end; i++) {
			const item = this.filtered[i];
			const isSelected = i === this.selectedIndex;
			const prefix = isSelected ? theme.fg("accent", " > ") : "   ";
			const label = isSelected ? theme.fg("accent", item.label) : item.label;
			const desc = item.description ? `  ${theme.fg("muted", item.description)}` : "";
			this.listContainer.addChild(new Text(`${prefix}${label}${desc}`, 0, 0));
		}
	}

	close(): void {
		this.handle.hide();
		this.onClose();
	}
}
