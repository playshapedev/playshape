import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { aiProviders } from '~~/server/database/schema'

const updateProviderSchema = z.object({
  name: z.string().min(1).optional(),
  baseUrl: z.string().url().optional().nullable(),
  // Write-only. A blank or missing key keeps the stored one; send
  // `clearApiKey: true` to remove it.
  apiKey: z.string().max(4096).optional().nullable(),
  clearApiKey: z.boolean().optional(),
})

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Provider ID is required' })
  }

  const parsed = await readValidatedBody(event, updateProviderSchema.parse)

  const db = useDb()

  const existing = db.select().from(aiProviders).where(eq(aiProviders.id, id)).get()
  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: 'Provider not found' })
  }

  const { apiKey, clearApiKey, ...rest } = parsed
  const keyUpdate = clearApiKey ? { apiKey: null } : apiKey ? { apiKey } : {}

  db.update(aiProviders)
    .set({
      ...rest,
      ...keyUpdate,
      updatedAt: new Date(),
    })
    .where(eq(aiProviders.id, id))
    .run()

  return toPublicProvider(db.select().from(aiProviders).where(eq(aiProviders.id, id)).get()!)
})
