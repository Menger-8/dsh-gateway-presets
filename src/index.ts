/**
 * Gateway compat presets for DeepSeek Harness: a plugin providing the optional
 * `llm-gateway-compat-presets` service, seeded with empirically verified
 * `openai-completions` compatibility facts about third-party gateways that
 * pi-ai's URL-derived detection cannot learn. `dsh-llm-pi-ai` reads the
 * service while resolving provider profiles, so a route whose endpoint
 * hostname matches a preset gets those compat defaults — under the profile's
 * own `compat`, over the installed catalog entry and pi-ai's guess.
 *
 * ```yaml
 * - id: gateway-presets
 *   name: '@menger-8/dsh-gateway-presets'
 *   config:
 *     presets:
 *       'gateway.example.com':
 *         supportsDeveloperRole: false
 *         thinkingFormat: deepseek
 * ```
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { compatSchema, LLM_GATEWAY_COMPAT_PRESETS } from '@deepseek-ai/dsh-llm-pi-ai'
import type { PiAiCompatProfile } from '@deepseek-ai/dsh-llm-pi-ai'
import { BUILTIN_GATEWAY_PRESETS } from './builtin.ts'
import { HostnameCompatPresetRegistry } from './presets.ts'

export { BUILTIN_GATEWAY_PRESETS } from './builtin.ts'
export { HostnameCompatPresetRegistry } from './presets.ts'

export const name = 'gateway-presets'

/** The presets plugin's config: extra presets merged over the shipped set, same hostname replacing it. */
export interface Config {
  /** Presets by hostname pattern; see {@link HostnameCompatPresetRegistry.register}. */
  presets?: Record<string, PiAiCompatProfile>
}

export const Config: z<Config> = z.object({
  presets: z.dict(compatSchema),
})

/** Build the registry this plugin serves: the shipped set under the configured extras. */
export function seedRegistry(config: Config): HostnameCompatPresetRegistry {
  const registry = new HostnameCompatPresetRegistry()
  const merged: Readonly<Record<string, PiAiCompatProfile>> = {
    ...BUILTIN_GATEWAY_PRESETS,
    ...config.presets,
  }
  for (const [hostname, compat] of Object.entries(merged)) registry.register(hostname, compat)
  return registry
}

/** Provide the gateway-compat preset registry. */
export function apply(ctx: Context, config: Config): void {
  ctx.provide(LLM_GATEWAY_COMPAT_PRESETS, seedRegistry(config))
}
