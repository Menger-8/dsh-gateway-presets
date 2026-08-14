/**
 * Hostname-keyed gateway-compat preset registry: presets pin `openai-completions`
 * compatibility facts for one endpoint hostname, so a gateway pi-ai's URL
 * detection does not know can be described as data instead of code.
 */

import type { GatewayCompat } from './compat.ts'

/** Cordis service key; matches the core seam's key so the two interoperate. */
export const LLM_GATEWAY_COMPAT_PRESETS = 'llm-gateway-compat-presets'

/** The preset registry this plugin provides and the core adapter may consume. */
export interface LlmGatewayCompatPresets {
  /** Bumped on every registration and disposal; consumers key caches on it. */
  readonly revision: number
  /** Register one preset for a bare hostname or a `*.suffix` pattern; returns the disposer. */
  register(hostname: string, compat: GatewayCompat): () => void
  /** The most specific preset matching this endpoint, or `undefined`. */
  match(baseURL: string): GatewayCompat | undefined
}

/** One hostname's valid shapes: a bare hostname or a `*.suffix` pattern. */
const HOSTNAME_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/

/** Normalize a registered hostname and fail loud on shapes the registry cannot match later. */
function normalizeHostname(hostname: string): string {
  const trimmed = hostname.trim().toLowerCase().replace(/\.+$/, '')
  if (trimmed.length === 0) throw new Error('dsh-gateway-presets: preset hostname must be non-empty')
  if (trimmed.includes('://')) {
    throw new Error(`dsh-gateway-presets: preset hostname "${hostname}" is a URL; preset keys are bare hostnames`
      + ' or "*.suffix" patterns')
  }
  const wildcard = trimmed.startsWith('*.')
  const labels = (wildcard ? trimmed.slice(2) : trimmed).split('.')
  for (const label of labels) {
    if (!HOSTNAME_PATTERN.test(label)) {
      throw new Error(`dsh-gateway-presets: preset hostname "${hostname}" has an invalid label "${label}"`)
    }
  }
  return trimmed
}

/** The hostname an endpoint names, or `undefined` when it names none. */
function hostnameOf(baseURL: string): string | undefined {
  try {
    const hostname = new URL(baseURL).hostname.toLowerCase().replace(/\.+$/, '')
    return hostname.length === 0 ? undefined : hostname
  } catch {
    return undefined
  }
}

/**
 * Endpoint-hostname-keyed registry of gateway compat presets. An exact
 * hostname beats every wildcard; among wildcards the longest suffix beats
 * shorter ones. Each registration is a detached copy, and disposal removes it.
 */
export class HostnameCompatPresetRegistry implements LlmGatewayCompatPresets {
  private readonly exact = new Map<string, GatewayCompat>()
  private readonly wildcard = new Map<string, GatewayCompat>()
  private currentRevision = 0

  get revision(): number {
    return this.currentRevision
  }

  register(hostname: string, compat: GatewayCompat): () => void {
    const normalized = normalizeHostname(hostname)
    const wildcard = normalized.startsWith('*.')
    const key = wildcard ? normalized.slice(2) : normalized
    if (this.exact.has(key) || this.wildcard.has(key)) {
      throw new Error(`dsh-gateway-presets: preset hostname "${hostname}" is already registered`)
    }
    const frozen = Object.fromEntries(
      Object.entries(compat).filter(([, value]) => value !== undefined),
    ) as GatewayCompat
    if (Object.keys(frozen).length === 0) {
      throw new Error(`dsh-gateway-presets: preset hostname "${hostname}" pins no compat fields`)
    }
    ;(wildcard ? this.wildcard : this.exact).set(key, frozen)
    this.currentRevision += 1
    return () => {
      ;(wildcard ? this.wildcard : this.exact).delete(key)
      this.currentRevision += 1
    }
  }

  match(baseURL: string): GatewayCompat | undefined {
    const hostname = hostnameOf(baseURL)
    if (hostname === undefined) return undefined
    const exact = this.exact.get(hostname)
    if (exact !== undefined) return exact
    let best: { suffix: string; compat: GatewayCompat } | undefined
    for (const [suffix, compat] of this.wildcard) {
      if (!hostname.endsWith(`.${suffix}`)) continue
      if (best === undefined || suffix.length > best.suffix.length) best = { suffix, compat }
    }
    return best?.compat
  }
}
