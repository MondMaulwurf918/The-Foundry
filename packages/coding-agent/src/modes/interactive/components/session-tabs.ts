import { existsSync } from "node:fs";
import type { Component } from "@mariozechner/pi-tui";
import type { SessionInfo } from "../../../core/session-manager.js";
import { theme } from "../theme/theme.js";

function formatRelativeTime(date: Date): string {
	const diffMs = Date.now() - date.getTime();
	const mins = Math.floor(diffMs / 60000);
	const hours = Math.floor(diffMs / 3600000);
	const days = Math.floor(diffMs / 86400000);
	if (mins < 1) return "now";
	if (mins < 60) return `${mins}m`;
	if (hours < 24) return `${hours}h`;
	if (days < 7) return `${days}d`;
	if (days < 30) return `${Math.floor(days / 7)}w`;
	return `${Math.floor(days / 365)}y`;
}

function truncateName(name: string, maxLen: number): string {
	if (name.length <= maxLen) return name;
	return `${name.slice(0, maxLen - 1)}…`;
}

export interface SessionTab {
	id: string;
	path: string;
	label: string;
	isActive: boolean;
}

export interface SessionTabsCallbacks {
	onSelect: (sessionPath: string) => void;
	onNew: () => void;
}

/**
 * A horizontal tab strip showing recent sessions with name and relative time.
 * Placed between the header and chat area.
 */
export class SessionTabsComponent implements Component {
	private sessions: SessionInfo[] = [];
	private activePath: string | null = null;

	constructor(
		_callbacks: SessionTabsCallbacks,
		private maxTabs = 8,
	) {}

	setSessions(sessions: SessionInfo[], activePath: string | null): void {
		this.sessions = sessions
			.filter((s) => s.cwd && existsSync(s.cwd))
			.sort((a, b) => b.modified.getTime() - a.modified.getTime())
			.slice(0, this.maxTabs);
		this.activePath = activePath;
	}

	invalidate(): void {
		// Nothing to invalidate - sessions are set externally
	}

	render(width: number): string[] {
		const lines: string[] = [];
		if (this.sessions.length === 0) return lines;

		const tabWidth = Math.max(
			10,
			Math.floor((width - 8 - (this.sessions.length + 1) * 2) / (this.sessions.length + 1)),
		);
		const parts: string[] = [];

		// New tab button
		parts.push(theme.fg("muted", "[") + theme.fg("accent", "+") + theme.fg("muted", "]"));

		for (const session of this.sessions) {
			const isActive = session.path === this.activePath;
			const name = session.name || session.firstMessage || "Untitled";
			const displayName = truncateName(name, tabWidth - 5);
			const time = formatRelativeTime(session.modified);
			const label = `${displayName} ${time}`;

			const tab = isActive ? `${theme.fg("accent", theme.bold(` ${label} `))}` : `${theme.fg("dim", ` ${label} `)}`;

			parts.push(tab);
		}

		lines.push(parts.join(" "));
		return lines;
	}
}
