# The Foundry

> **The Smith** is the coding agent inside The Foundry. See **[packages/coding-agent](packages/coding-agent)** for installation and usage.

The Foundry is a monorepo toolkit for building AI coding agents. It provides:

- **15 built-in tools** for the agent: read, write, edit, bash, grep, find, ls, git_diff, git_commit, git_branch, web_fetch, web_search, code_interpreter, screenshot, rename_session
- **Swarm mode** -- decompose tasks into parallel worker agents with isolated sandboxes
- **Sandbox FS** -- staged file mutations with approval flow before applying to working tree
- **Memory store** -- persistent vector memory with `memory_store` / `memory_recall`
- **30+ LLM providers** -- OpenAI, Anthropic, Google, Bedrock, Mistral, local (Ollama, LM Studio, vLLM, etc.)
- **Extension system** -- TypeScript extensions for custom tools, commands, UI widgets, and hooks
- **TUI** -- terminal UI with differential rendering, image display, session tabs, command palette, context inspector
- **4 run modes** -- interactive TUI, headless print, JSON-RPC, and SDK embedding

## Packages

| Package | Description |
|---------|-------------|
| **[@mariozechner/pi-ai](packages/ai)** | Unified multi-provider LLM API |
| **[@mariozechner/pi-agent-core](packages/agent)** | Agent runtime with tool calling |
| **[@mariozechner/pi-coding-agent](packages/coding-agent)** | The Smith coding agent CLI |
| **[@mariozechner/pi-tui](packages/tui)** | Terminal UI library |
| **[@mariozechner/pi-web-ui](packages/web-ui)** | Web UI components |

## Quick Start

```bash
npm install
./smith-test.sh        # Run The Smith from source
```

Or compile to standalone binary:

```bash
cd packages/coding-agent
npm run build:binary   # Requires Bun. Produces dist/foundry.exe
```

## Key Features

### Swarm Mode (`Ctrl+W`)
Toggle swarm mode to become a conductor. Describe a high-level task and The Smith decomposes it into parallel worker agents, each running in an isolated sandbox with full tool access. Monitor progress with `/swarm`.

### Sandbox Mode
Enable in `/settings` to stage all file writes for approval. `Ctrl+Y` applies, `Ctrl+Shift+Y` discards. Merge conflict detection built in.

### Extensions
Drop TypeScript files in `.pi/extensions/` to add custom tools, slash commands, TUI widgets, and event hooks. See `packages/coding-agent/docs/extensions.md`.

### Built-in Extensions
- `.pi/extensions/swarm.ts` -- worker orchestration
- `.pi/extensions/memory.ts` -- persistent memory store
- `.pi/extensions/prompt-url-widget.ts` -- GitHub PR/issue metadata
- `.pi/extensions/tps.ts` -- tokens-per-second display

## Development

```bash
npm run build         # Build all packages
npm run check         # Lint, format, type check
./test.sh             # Run tests
```

## License

MIT
