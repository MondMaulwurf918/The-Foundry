import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export interface MemoryEntry {
	id: string;
	timestamp: string;
	content: string;
	tags: string[];
	context: string;
}

/**
 * Simple keyword-based vector store for agent memory.
 * Stores text entries with tags and context, supports similarity search.
 * No external dependencies required.
 */
export class MemoryStore {
	private entries: MemoryEntry[] = [];
	private storagePath: string;
	private wordIndex = new Map<string, Set<number>>(); // word -> entry indices

	constructor(storageDir: string) {
		this.storagePath = join(storageDir, "memory.jsonl");
	}

	async init(): Promise<void> {
		await mkdir(join(this.storagePath, ".."), { recursive: true });
		if (existsSync(this.storagePath)) {
			const content = await readFile(this.storagePath, "utf-8");
			const lines = content.trim().split("\n").filter(Boolean);
			for (const line of lines) {
				try {
					const entry = JSON.parse(line) as MemoryEntry;
					this.entries.push(entry);
					this.indexEntry(entry, this.entries.length - 1);
				} catch {
					// skip malformed
				}
			}
		}
	}

	private indexEntry(entry: MemoryEntry, idx: number): void {
		const text = `${entry.content} ${entry.tags.join(" ")} ${entry.context}`.toLowerCase();
		const words = text.split(/[^a-z0-9]+/).filter((w) => w.length > 1);
		for (const word of words) {
			let indices = this.wordIndex.get(word);
			if (!indices) {
				indices = new Set();
				this.wordIndex.set(word, indices);
			}
			indices.add(idx);
		}
	}

	async store(content: string, tags: string[] = [], context = ""): Promise<MemoryEntry> {
		const entry: MemoryEntry = {
			id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
			timestamp: new Date().toISOString(),
			content,
			tags,
			context,
		};
		this.entries.push(entry);
		this.indexEntry(entry, this.entries.length - 1);
		await this.persist(entry);
		return entry;
	}

	async recall(query: string, limit = 5): Promise<MemoryEntry[]> {
		const queryWords = query
			.toLowerCase()
			.split(/[^a-z0-9]+/)
			.filter((w) => w.length > 1);

		// Score each entry by word overlap
		const scored = this.entries.map((entry, idx) => {
			const text = `${entry.content} ${entry.tags.join(" ")} ${entry.context}`.toLowerCase();
			const textWords = text.split(/[^a-z0-9]+/).filter((w) => w.length > 1);
			let score = 0;
			for (const qw of queryWords) {
				if (textWords.includes(qw)) score += 1;
				// Partial match bonus
				for (const tw of textWords) {
					if (tw.length > 3 && qw.length > 3 && (tw.includes(qw) || qw.includes(tw))) {
						score += 0.5;
					}
				}
			}
			// Tag match bonus
			for (const tag of entry.tags) {
				if (queryWords.includes(tag.toLowerCase())) score += 2;
			}
			return { entry, score, idx };
		});

		return scored
			.filter((s) => s.score > 0)
			.sort((a, b) => b.score - a.score)
			.slice(0, limit)
			.map((s) => s.entry);
	}

	async recallByTag(tag: string): Promise<MemoryEntry[]> {
		const lower = tag.toLowerCase();
		return this.entries.filter((e) => e.tags.some((t) => t.toLowerCase() === lower));
	}

	async clear(): Promise<void> {
		this.entries = [];
		this.wordIndex.clear();
	}

	private async persist(entry: MemoryEntry): Promise<void> {
		try {
			await writeFile(this.storagePath, `${JSON.stringify(entry)}\n`, { flag: "a" });
		} catch {
			// ignore persist errors
		}
	}

	get count(): number {
		return this.entries.length;
	}
}
