import type { RollbackManager } from "./rollback-manager.js";
import type { SnapshotManager } from "./snapshot-manager.js";

export type SafetyLevel = "safe" | "requires-approval" | "blocked";

export interface SafetyCheck {
	allowed: boolean;
	level: SafetyLevel;
	reason: string;
	needsSnapshot: boolean;
}

export interface SafetyEnforcerOptions {
	autoAllowTools?: string[];
	blockedTools?: string[];
	approvalTools?: string[];
}

const DEFAULT_AUTO_ALLOW = new Set(["read", "grep", "find", "ls", "git_diff", "git_branch", "rename_session"]);
const DEFAULT_APPROVAL = new Set(["write", "edit", "git_commit", "bash"]);
const DEFAULT_BLOCKED = new Set<string>();

/**
 * Centralized safety enforcer.
 * Classifies tools as safe, requires-approval, or blocked.
 */
export class SafetyEnforcer {
	private autoAllow: Set<string>;
	private approval: Set<string>;
	private blocked: Set<string>;
	private snapshotManager: SnapshotManager;
	private rollbackManager: RollbackManager;

	constructor(
		snapshotManager: SnapshotManager,
		rollbackManager: RollbackManager,
		options: SafetyEnforcerOptions = {},
	) {
		this.snapshotManager = snapshotManager;
		this.rollbackManager = rollbackManager;
		this.autoAllow = new Set([...DEFAULT_AUTO_ALLOW, ...(options.autoAllowTools ?? [])]);
		this.approval = new Set([...DEFAULT_APPROVAL, ...(options.approvalTools ?? [])]);
		this.blocked = new Set([...(options.blockedTools ?? []), ...DEFAULT_BLOCKED]);
	}

	check(toolName: string): SafetyCheck {
		if (this.blocked.has(toolName)) {
			return { allowed: false, level: "blocked", reason: `"${toolName}" is blocked`, needsSnapshot: false };
		}
		if (this.autoAllow.has(toolName)) {
			return { allowed: true, level: "safe", reason: `"${toolName}" is auto-allowed`, needsSnapshot: false };
		}
		if (this.approval.has(toolName)) {
			return {
				allowed: true,
				level: "requires-approval",
				reason: `"${toolName}" requires approval`,
				needsSnapshot: true,
			};
		}
		return { allowed: true, level: "safe", reason: `"${toolName}" is unknown, default safe`, needsSnapshot: false };
	}

	addAutoAllow(toolName: string): void {
		this.autoAllow.add(toolName);
		this.approval.delete(toolName);
		this.blocked.delete(toolName);
	}

	blockTool(toolName: string): void {
		this.autoAllow.delete(toolName);
		this.approval.delete(toolName);
		this.blocked.add(toolName);
	}

	async snapshot(path: string, operation: "write" | "edit"): Promise<void> {
		await this.snapshotManager.captureFile(path, operation);
	}

	canRollback(): boolean {
		return this.rollbackManager.hasDirtyFiles();
	}

	async rollbackAll(): Promise<void> {
		await this.rollbackManager.rollbackAll();
	}

	getSummary() {
		return {
			autoAllow: this.autoAllow.size,
			approval: this.approval.size,
			blocked: this.blocked.size,
			mutatedFiles: this.rollbackManager.getMutatedPaths().size,
		};
	}
}
