import type { Api, Model } from "@mariozechner/pi-ai";

const DISCOVERY_TIMEOUT_MS = 1000;

export interface DiscoveredProvider {
	name: string;
	displayName: string;
	baseUrl: string;
	models: Array<{ id: string; name: string }>;
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T | undefined> {
	try {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), DISCOVERY_TIMEOUT_MS);
		try {
			const response = await fetch(url, { signal: controller.signal });
			if (!response.ok) return undefined;
			return (await response.json()) as T;
		} finally {
			clearTimeout(timer);
		}
	} catch {
		return undefined;
	}
}

async function discoverOllama(): Promise<DiscoveredProvider | undefined> {
	const data = await fetchJsonWithTimeout<{ models?: Array<{ name: string }> }>("http://localhost:11434/api/tags");
	if (!data?.models?.length) return undefined;
	return {
		name: "ollama",
		displayName: "Ollama",
		baseUrl: "http://localhost:11434/v1",
		models: data.models.map((m) => ({ id: m.name, name: m.name })),
	};
}

async function discoverOpenAICompat(
	providerName: string,
	displayName: string,
	baseUrl: string,
): Promise<DiscoveredProvider | undefined> {
	const data = await fetchJsonWithTimeout<{ data?: Array<{ id: string }> }>(`${baseUrl}/models`);
	if (!data?.data?.length) return undefined;
	return {
		name: providerName,
		displayName,
		baseUrl,
		models: data.data.map((m) => ({ id: m.id, name: m.id })),
	};
}

export async function discoverLocalProviders(): Promise<DiscoveredProvider[]> {
	const results = await Promise.allSettled([
		discoverOllama(),
		discoverOpenAICompat("lm-studio", "LM Studio", "http://localhost:1234/v1"),
		discoverOpenAICompat("jan", "Jan", "http://localhost:1337/v1"),
		discoverOpenAICompat("gpt4all", "GPT4All", "http://localhost:4891/v1"),
		discoverOpenAICompat("llama-cpp", "llama.cpp", "http://localhost:8080/v1"),
		discoverOpenAICompat("vllm", "vLLM", "http://localhost:8000/v1"),
		discoverOpenAICompat("koboldcpp", "KoboldCPP", "http://localhost:5001/v1"),
		// MLX-LM serves an OpenAI-compatible endpoint
		discoverOpenAICompat("mlx", "MLX", "http://localhost:8080/v1"),
	]);

	return results
		.filter((r): r is PromiseFulfilledResult<DiscoveredProvider> => r.status === "fulfilled" && r.value !== undefined)
		.map((r) => r.value);
}

export function discoveredProviderToModels(provider: DiscoveredProvider): Model<Api>[] {
	return provider.models.map(
		(m) =>
			({
				id: m.id,
				name: m.name,
				api: "openai-completions" as Api,
				provider: provider.name,
				baseUrl: provider.baseUrl,
				reasoning: false,
				thinkingLevelMap: undefined,
				input: ["text"] as ("text" | "image")[],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 128000,
				maxTokens: 16384,
				headers: undefined,
				compat: undefined,
			}) as Model<Api>,
	);
}
