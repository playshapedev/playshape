import type { aiProviders } from '../database/schema'

type AIProviderRow = typeof aiProviders.$inferSelect

export type PublicAIProvider = Omit<AIProviderRow, 'apiKey'> & { hasApiKey: boolean }

/**
 * The shape of a provider that may leave the server. API keys are write-only:
 * responses say whether a key is stored, never what it is.
 */
export function toPublicProvider(provider: AIProviderRow): PublicAIProvider {
  const { apiKey, ...rest } = provider
  return { ...rest, hasApiKey: !!apiKey }
}
