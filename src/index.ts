/**
 * dsh-gateway-presets: a self-sufficient DeepSeek Harness plugin that makes
 * third-party OpenAI-compatible gateways speak their actual dialect.
 *
 * It owns two things:
 * - its own pi-ai adapter, registering one provider route per configured
 *   gateway with the hostname-matched preset compat applied — so stock
 *   DeepSeek Harness needs no core patch to serve these gateways;
 * - the optional `llm-gateway-compat-presets` service (provided only when no
 *   other plugin already serves it), so builds with the core consumer seam
 *   (the Menger-8 fork, future upstream) reuse the same preset data.
 *
 * ```yaml
 * - id: gateway-presets
 *   name: '@menger-8/dsh-gateway-presets'
 *   config:
 *     providers:
 *       my-gateway:
 *         baseURL: https://ark.cn-beijing.volces.com/api/coding/v3
 *         apiKeyEnv: MY_GATEWAY_API_KEY
 *         models:
 *           - id: deepseek-v4-flash-ga-260731
 *             reasoningEfforts: { off: null, high: high, max: max }
 * ```
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { LlmError, resolveRetryPolicy } from '@deepseek-ai/dsh-llm'
import { PiAiAdapter } from '@deepseek-ai/dsh-llm-pi-ai'
import type { ResolvedPiAiProviderProfile } from '@deepseek-ai/dsh-llm-pi-ai'
import { BUILTIN_GATEWAY_PRESETS } from './builtin.ts'
import { THINKING_LEVELS } from './compat.ts'
import type { GatewayCompat, GatewayProvider } from './compat.ts'
import { HostnameCompatPresetRegistry, LLM_GATEWAY_COMPAT_PRESETS } from './presets.ts'
import { buildProvider, configuredMaxTokens } from './provider.ts'

export { BUILTIN_GATEWAY_PRESETS } from './builtin.ts'
export { HostnameCompatPresetRegistry, LLM_GATEWAY_COMPAT_PRESETS } from './presets.ts'
export type { GatewayCompat, GatewayModel, GatewayProvider, ReasoningEfforts } from './compat.ts'

export const name = 'gateway-presets'

/** The plugin's config: gateway routes plus hostname-keyed preset data. */
export interface Config {
  /** Presets by hostname pattern, merged over the shipped set (same key replaces it). */
  presets?: Record<string, GatewayCompat>
  /** Gateway routes this plugin registers; each becomes a selectable provider. */
  providers?: Record<string, GatewayProvider>
}

const compatSchema: z<GatewayCompat> = z.object({
  thinkingFormat: z.union(['openai', 'deepseek', 'openrouter', 'together', 'zai', 'qwen', 'string-thinking', 'ant-ling']),
  supportsReasoningEffort: z.boolean(),
  supportsStore: z.boolean(),
  supportsDeveloperRole: z.boolean(),
  maxTokensField: z.union(['max_tokens', 'max_completion_tokens']),
  requiresToolResultName: z.boolean(),
  requiresAssistantAfterToolResult: z.boolean(),
  requiresThinkingAsText: z.boolean(),
  requiresReasoningContentOnAssistantMessages: z.boolean(),
})

const reasoningEfforts = z.dict(
  z.union([z.string(), z.const(null)]),
  z.union(THINKING_LEVELS),
) as unknown as z<Record<string, string | null>>

const modelSchema = z.object({
  id: z.string().required(),
  name: z.string(),
  contextWindow: z.number().step(1).min(1),
  maxTokens: z.number().step(1).min(1),
  reasoningEfforts: z.union([z.const(false), reasoningEfforts]),
  compat: compatSchema,
})

const providerSchema = z.object({
  displayName: z.string(),
  baseURL: z.string().required(),
  apiKeyEnv: z.string(),
  compat: compatSchema,
  models: z.array(modelSchema).default([]),
})

export const Config: z<Config> = z.object({
  presets: z.dict(compatSchema).default({}),
  providers: z.dict(providerSchema).default({}),
})

/** Seed the registry with the shipped set under the configured extras. */
export function seedRegistry(config: Config): HostnameCompatPresetRegistry {
  const registry = new HostnameCompatPresetRegistry()
  const merged: Readonly<Record<string, GatewayCompat>> = {
    ...BUILTIN_GATEWAY_PRESETS,
    ...config.presets,
  }
  for (const [hostname, compat] of Object.entries(merged)) registry.register(hostname, compat)
  return registry
}

/** Resolve one route's credential through the optional credentials seam, then the environment. */
function credentialResolver(ctx: Context): (provider: string, profile: ResolvedPiAiProviderProfile) => Promise<string | undefined> {
  return async (_provider, profile) => {
    const ref = profile.apiKeyEnv
    if (ref === undefined) return undefined
    const credentials = ctx.get('credentials')
    const hit = credentials !== undefined
      ? (await credentials.resolve(ref))?.value
      : process.env[String(ref)]
    if (hit === undefined || hit.length === 0) {
      throw new LlmError(
        `dsh-gateway-presets: no credential for route "${profile.provider}"; its profile resolves ${String(ref)}`,
        'MISSING_CREDENTIAL',
      )
    }
    return hit
  }
}

/**
 * Mount the plugin: seed the preset registry, register one pi-ai adapter for
 * every configured gateway route, and provide the preset service when nothing
 * else does.
 * @param ctx - Cordis context.
 * @param config - the plugin's validated config.
 */
export function apply(ctx: Context, config: Config): void {
  const registry = seedRegistry(config)
  ctx.effect(() => {
    const profiles = new Map<string, ResolvedPiAiProviderProfile>()
    const routes: string[] = []
    for (const [route, source] of Object.entries(config.providers)) {
      if (route.length === 0) throw new Error('dsh-gateway-presets: provider names must be non-empty')
      if (source.baseURL.length === 0) {
        throw new Error(`dsh-gateway-presets: provider "${route}" has an empty baseURL`)
      }
      const seen = new Set<string>()
      for (const model of source.models) {
        if (model.id.length === 0) throw new Error(`dsh-gateway-presets: provider "${route}" has a model with an empty id`)
        if (seen.has(model.id)) throw new Error(`dsh-gateway-presets: provider "${route}" lists model "${model.id}" more than once`)
        seen.add(model.id)
      }
      const preset = registry.match(source.baseURL)
      const displayName = source.displayName ?? route
      profiles.set(route, {
        provider: route,
        displayName,
        ...source.apiKeyEnv === undefined ? {} : { apiKeyEnv: credentialRef(source.apiKeyEnv) },
        streamIdleTimeoutMs: 300_000,
        retryPolicy: resolveRetryPolicy(undefined, 'dsh-gateway-presets: retryPolicy'),
        configuredMaxTokens: configuredMaxTokens(source),
        piProvider: buildProvider(route, source, preset),
      })
      routes.push(route)
    }
    // A bare mount with no routes is the dormant posture: nothing registers.
    if (routes.length === 0) return
    const adapter = new PiAiAdapter({
      profiles: () => profiles,
      resolveApiKey: credentialResolver(ctx),
    })
    const registration = ctx.llm.registerAdapter(routes, adapter)
    return () => {
      registration()
    }
  }, 'gateway-presets.adapter()')
  // Provide the preset service only when no other plugin already serves it,
  // so mounting this plugin beside a core with the same seam composes instead
  // of colliding.
  ctx.effect(() => {
    if (ctx.get(LLM_GATEWAY_COMPAT_PRESETS) !== undefined) return
    return ctx.provide(LLM_GATEWAY_COMPAT_PRESETS, registry)
  }, 'gateway-presets.service()')
}
