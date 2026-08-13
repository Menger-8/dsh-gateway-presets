/**
 * The gateway compat presets this plugin ships. Each entry is a protocol fact
 * about a third-party endpoint that pi-ai's URL-derived detection cannot
 * learn, **verified against the endpoint before landing** — never a
 * preference.
 *
 * Contribute a gateway in three steps:
 *   1. Run `tools/probe-gateway.ps1 -BaseUrl <endpoint> -KeyRef <KEY_NAME>`
 *      against the gateway (the key must exist in your DSH credentials file);
 *   2. Keep only the facts the probe proves (a 400 on the developer-role
 *      request means `supportsDeveloperRole: false`; accepted efforts become
 *      the offered levels);
 *   3. Add one entry below and name the evidence in its comment, then open a
 *      pull request.
 */

import type { PiAiCompatProfile } from '@deepseek-ai/dsh-llm-pi-ai'

/** The gateway compat presets this plugin ships, keyed by hostname pattern. */
export const BUILTIN_GATEWAY_PRESETS: Readonly<Record<string, PiAiCompatProfile>> = {
  // Volcengine Ark (火山方舟) OpenAI-compatible coding endpoints reject the
  // `developer` system role — only `system`/`assistant`/`user`/`tool` are
  // accepted — while their reasoning models keep thinking enabled by default
  // and accept `reasoning_effort` in the OpenAI dialect, which detection
  // already guesses correctly. The one fact their URL would get wrong is the
  // role, so the preset pins exactly that. The `*.` covers every Ark region
  // host (ark.cn-beijing, ark.cn-shanghai, …) under one entry.
  // Evidence: tools/probe-gateway.ps1 against ark.cn-beijing.volces.com,
  // 2026-08-14 — levels accepted in both dialects, developer role 400.
  '*.volces.com': { supportsDeveloperRole: false },
}
