/**
 * The gateway-compat vocabulary this plugin owns: the nine `openai-completions`
 * dialect switches a preset or a provider may pin, independent of the core
 * adapter's schema so the plugin works on stock DeepSeek Harness builds.
 */

import type { ModelThinkingLevel } from '@earendil-works/pi-ai'

/** Reasoning-dispatch wire formats a preset may name. */
export type ThinkingFormat =
  | 'openai' | 'deepseek' | 'openrouter' | 'together' | 'zai' | 'qwen' | 'string-thinking' | 'ant-ling'

/**
 * The `openai-completions` compatibility switches a preset, route, or model
 * may pin. The offered set covers the endpoint-dialect facts a gateway switch
 * changes for chat.
 */
export interface GatewayCompat {
  /** Reasoning parameter format the endpoint expects. */
  thinkingFormat?: ThinkingFormat
  /** Whether the endpoint accepts `reasoning_effort`. */
  supportsReasoningEffort?: boolean
  /** Whether the endpoint accepts `store`. */
  supportsStore?: boolean
  /** Whether the endpoint accepts the `developer` system role instead of `system`. */
  supportsDeveloperRole?: boolean
  /** Which field caps output tokens. */
  maxTokensField?: 'max_tokens' | 'max_completion_tokens'
  /** Whether tool results require a `name`. */
  requiresToolResultName?: boolean
  /** Whether a user message after tool results needs an assistant message in between. */
  requiresAssistantAfterToolResult?: boolean
  /** Whether thinking blocks must be sent as `<thinking>`-delimited text. */
  requiresThinkingAsText?: boolean
  /** Whether replayed assistant messages must echo an empty `reasoning_content`. */
  requiresReasoningContentOnAssistantMessages?: boolean
}

/** Selectable thinking levels as `{ level: wire spelling }`; only `off` may leave the value empty. */
export type ReasoningEfforts = Record<string, string | null>

/** One model a gateway route serves. */
export interface GatewayModel {
  /** Wire model id the endpoint accepts. */
  id: string
  /** Display name for selectors; defaults to the id. */
  name?: string
  /** Maximum combined request and response context in tokens. */
  contextWindow?: number
  /** Maximum output tokens. */
  maxTokens?: number
  /**
   * Selectable thinking levels; `false` declares a non-reasoning model, absent
   * keeps the provider's default behavior with no level picker.
   */
  reasoningEfforts?: false | ReasoningEfforts
  /** Dialect switches for this model, winning over the route's and the preset's. */
  compat?: GatewayCompat
}

/** One gateway route this plugin owns. */
export interface GatewayProvider {
  /** Display name for selectors; defaults to the route key. */
  displayName?: string
  /** Endpoint base; `/chat/completions` is appended. */
  baseURL: string
  /** Credential reference resolved per request through the credentials service. */
  apiKeyEnv?: string
  /** Dialect switches for every model on the route; a model's own wins per field. */
  compat?: GatewayCompat
  /** The models this route serves. */
  models: GatewayModel[]
}

/** Every pi-ai thinking level, in escalation order; the drift gate for the schema. */
export const THINKING_LEVELS = [
  'off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max',
] as const satisfies readonly ModelThinkingLevel[]
