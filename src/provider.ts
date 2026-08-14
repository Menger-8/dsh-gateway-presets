/**
 * Materialize one gateway route's pi-ai provider: hand-declared models with
 * the route's preset compat applied, so the harness request path speaks the
 * endpoint's actual dialect without any core-adapter support.
 */

import { createProvider } from '@earendil-works/pi-ai'
import { openAICompletionsApi } from '@earendil-works/pi-ai/api/openai-completions.lazy'
import type { Api, ApiKeyAuth, Model, ModelThinkingLevel, OpenAICompletionsCompat, Provider, ThinkingLevelMap } from '@earendil-works/pi-ai'
import { THINKING_LEVELS } from './compat.ts'
import type { GatewayCompat, GatewayModel, GatewayProvider, ReasoningEfforts } from './compat.ts'

/** Context capacity assumed for a model that names none. */
const DEFAULT_CONTEXT_WINDOW = 262_144
/** Output capability assumed for a model that names none. */
const DEFAULT_MAX_TOKENS = 32_768
/** Pricing is not this plugin's fact; pi-ai still requires the block. */
const NO_COST = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }

/**
 * The thinking-level map one `reasoningEfforts` declaration produces, with
 * every level decided explicitly: undeclared levels are pinned unsupported
 * rather than left to pi-ai's asymmetric defaulting, and a valueless `off`
 * stays absent from the map — which pi-ai reads as "supported, send nothing".
 * @param efforts - the declared levels.
 * @returns the map dispatch reads.
 */
function thinkingLevelMap(efforts: ReasoningEfforts): ThinkingLevelMap {
  const map: ThinkingLevelMap = {}
  for (const level of THINKING_LEVELS) {
    const wire = efforts[level]
    if (wire === undefined) {
      map[level] = null
    } else if (wire !== null) {
      map[level] = wire
    }
  }
  return map
}

/**
 * The effective compat block for one model: the gateway preset matched against
 * the route's endpoint, under the route's own switches, under the model's.
 * @param preset - the hostname-matched preset, when any.
 * @param route - the route-level switches, when any.
 * @param model - the model-level switches, when any.
 * @returns the merged facts, or `undefined` when nothing pins anything.
 */
function mergedCompat(
  preset: GatewayCompat | undefined,
  route: GatewayCompat | undefined,
  model: GatewayCompat | undefined,
): OpenAICompletionsCompat | undefined {
  const merged: OpenAICompletionsCompat = { ...preset, ...route, ...model }
  return Object.keys(merged).length === 0 ? undefined : merged
}

/** Api-key auth resolved from the harness's per-request credential override. */
function harnessApiKeyAuth(name: string): ApiKeyAuth {
  return {
    name,
    resolve: ({ credential }) => Promise.resolve({
      auth: credential?.key === undefined ? {} : { apiKey: credential.key },
      source: name,
    }),
  }
}

/**
 * Build the pi-ai model descriptor for one configured entry.
 * @param route - the provider route key.
 * @param profile - the route's profile.
 * @param preset - the gateway preset matched against the route's endpoint.
 * @param entry - the configured model entry.
 * @returns the materialized model.
 */
export function buildModel(
  route: string,
  profile: GatewayProvider,
  preset: GatewayCompat | undefined,
  entry: GatewayModel,
): Model<Api> {
  const efforts = entry.reasoningEfforts
  const compat = mergedCompat(preset, profile.compat, entry.compat)
  return {
    id: entry.id,
    name: entry.name ?? entry.id,
    api: 'openai-completions',
    provider: route,
    baseUrl: profile.baseURL,
    input: ['text'],
    cost: NO_COST,
    contextWindow: entry.contextWindow ?? DEFAULT_CONTEXT_WINDOW,
    maxTokens: entry.maxTokens ?? DEFAULT_MAX_TOKENS,
    ...efforts === undefined || efforts === false
      ? { reasoning: false }
      : { reasoning: true, thinkingLevelMap: thinkingLevelMap(efforts) },
    ...compat === undefined ? {} : { compat },
  }
}

/**
 * Build the pi-ai provider one route registers into the harness seam.
 * @param route - the provider route key.
 * @param profile - the route's profile.
 * @param preset - the gateway preset matched against the route's endpoint.
 * @returns the provider serving this route's models with its dialect facts.
 */
export function buildProvider(
  route: string,
  profile: GatewayProvider,
  preset: GatewayCompat | undefined,
): Provider {
  return createProvider({
    id: route,
    name: profile.displayName ?? route,
    baseUrl: profile.baseURL,
    auth: harnessApiKeyAuth(profile.displayName ?? route),
    models: profile.models.map(entry => buildModel(route, profile, preset, entry)),
    api: openAICompletionsApi(),
  })
}

/** The explicit output caps one profile configured, by model id. */
export function configuredMaxTokens(profile: GatewayProvider): ReadonlyMap<string, number> {
  const caps = new Map<string, number>()
  for (const entry of profile.models) {
    if (entry.maxTokens !== undefined) caps.set(entry.id, entry.maxTokens)
  }
  return caps
}

/** Re-export the level vocabulary for callers that validate declarations. */
export type { ModelThinkingLevel }
