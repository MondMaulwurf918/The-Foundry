export function getSmithUserAgent(version: string): string {
	const runtime = process.versions.bun ? `bun/${process.versions.bun}` : `node/${process.version}`;
	return `smith/${version} (${process.platform}; ${runtime}; ${process.arch})`;
}
