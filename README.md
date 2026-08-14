# dsh-gateway-presets

[English](README.md) | [中文](README.zh.md)

Gateway compat presets for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness): a community plugin that provides the optional `llm-gateway-compat-presets` service of `dsh-llm-pi-ai`, seeded with **empirically verified** `openai-completions` compatibility facts about third-party gateways that pi-ai's URL-derived detection cannot learn. Point a provider at a known gateway and the dialect facts apply themselves — no core change, no hand-written `compat` block.

It is a **general** gateway-compatibility layer, not a one-endpoint patch: the registry pins any subset of the nine compat switches for any hostname pattern, and the shipped set is data anyone can extend with a probe result. Volcengine Ark is simply the first verified entry.

## The problem this solves

OpenAI-compatible gateways disagree on a small surface of protocol facts that pi-ai guesses from the endpoint URL: the system role (`system` vs `developer`), the reasoning dialect, the output-cap field, and the replay rules. A private gateway's URL says nothing, so the guess is wrong often enough to matter. The shipped example: **Volcengine Ark rejects the `developer` role outright**, so any reasoning model pointed at it fails every request with a 400 until the role fact is pinned — which is exactly what the built-in `*.volces.com` preset does. Every other gateway gets the same treatment through a one-line data contribution.

## Requirements

This plugin provides the `llm-gateway-compat-presets` service. It only takes effect in a DeepSeek Harness build whose `dsh-llm-pi-ai` **consumes** that service — that is, the [Menger-8 fork](https://github.com/Menger-8/deepseek-harness) today, and upstream once the [Discussion #564](https://github.com/deepseek-ai/deepseek-harness/discussions/564) lands. Stock upstream builds ignore the service, so installing this package into them changes nothing. The plugin also composes with any future build that ships the same seam.

Use it today with the fork:

```sh
git clone https://github.com/Menger-8/deepseek-harness.git
cd deepseek-harness
pnpm install
pnpm run build
pnpm dsh web
```

(The fork's shipped composition already mounts a gateway-presets provider, so the standalone package is only needed when you want to compose your own preset set.)

## Installation

```sh
pnpm add @menger-8/dsh-gateway-presets
```

Mount it beside the pi-ai adapter in your `cordis.yml` (or any composition patch layer):

```yaml
- id: gateway-presets
  name: '@menger-8/dsh-gateway-presets'
```

Then declare the models' thinking levels in your `llm-pi-ai:` settings section as usual (`reasoningEfforts`); the preset supplies the endpoint facts. Full walkthrough: see [CONTRIBUTING](#contributing) and the [DeepSeek Harness docs](https://github.com/deepseek-ai/deepseek-harness).

## The shipped set

The shipped set is intentionally small: every entry must be probe-verified before landing. Contribute the gateways you own or use — see [Contributing](#contributing).

| Hostname pattern | Facts | Evidence |
|---|---|---|
| `*.volces.com` | `supportsDeveloperRole: false` | Volcengine Ark OpenAI-compatible coding endpoints reject the `developer` role (`system`/`assistant`/`user`/`tool` only), while their reasoning models accept `reasoning_effort` in the OpenAI dialect — which detection already guesses — so the role is the one fact the URL gets wrong. Probed 2026-08-14 with `tools/probe-gateway.ps1`. |

## Configuration

```yaml
- id: gateway-presets
  name: '@menger-8/dsh-gateway-presets'
  config:
    presets:
      # Replaces the shipped entry for the same hostname pattern.
      '*.volces.com':
        supportsDeveloperRole: false
        supportsStore: true
      # Adds one for a private gateway.
      'gateway.example.com':
        thinkingFormat: deepseek
        supportsReasoningEffort: true
```

Preset values carry the same fields as the profile's `compat` block: `thinkingFormat`, `supportsReasoningEffort`, `supportsStore`, `supportsDeveloperRole`, `maxTokensField`, `requiresToolResultName`, `requiresAssistantAfterToolResult`, `requiresThinkingAsText`, `requiresReasoningContentOnAssistantMessages`.

## The seam

- `register(hostname, compat)` — one preset for a bare hostname or a `*.suffix` pattern (subdomains only). Duplicates fail loud; the returned disposer removes it.
- `match(baseURL)` — the most specific preset matching the endpoint: exact hostnames beat wildcards, longer suffixes beat shorter ones.
- `revision` — bumped on every registration and disposal, so the consuming adapter keys its memoization on the live registry.

Plugins may provide their own registry via `ctx.provide(LLM_GATEWAY_COMPAT_PRESETS, registry)` instead of mounting this one. Presets pin compat facts only — reasoning levels remain each model's `reasoningEfforts` capability.

## Contributing

A preset is a data contribution. Three steps:

1. Run the probe against the gateway:
   ```powershell
   powershell -File tools/probe-gateway.ps1 -BaseUrl https://<gateway>/v1 -KeyRef <YOUR_KEY_NAME>
   ```
   (the key must exist in your `$DSH_HOME/.credentials.yaml`; the script never prints it)
2. Keep only what the probe proves: accepted efforts become the offered levels; a 400 on the developer-role request means `supportsDeveloperRole: false`; a refused OpenAI dialect that answers with `thinking.type` means `thinkingFormat: deepseek`.
3. Add the entry to `src/builtin.ts` with the evidence named in its comment, and open a pull request.

The probe output template is also the answer to "what does this gateway actually support?" — share it in the PR description.

## License

MIT
