import { z } from 'zod'
import { eq, and } from 'drizzle-orm'
import { skills } from '~~/server/database/schema'

const updateSkillSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  // null or blank clears the description
  description: z.string().trim().max(2000).nullable().optional().transform(v => v === null ? '' : v),
  sortOrder: z.number().int().min(0).max(100_000).optional(),
})

export default defineEventHandler(async (event) => {
  const projectId = getRouterParam(event, 'id')
  const skillId = getRouterParam(event, 'skillId')
  if (!projectId || !skillId) {
    throw createError({ statusCode: 400, statusMessage: 'Project ID and Skill ID are required' })
  }

  const parsed = await readValidatedBody(event, updateSkillSchema.parse)

  const db = useDb()
  const where = and(eq(skills.id, skillId), eq(skills.projectId, projectId))

  const existing = db.select().from(skills).where(where).get()
  if (!existing) {
    throw createError({ statusCode: 404, statusMessage: 'Skill not found' })
  }

  db.update(skills)
    .set({ ...parsed, updatedAt: new Date() })
    .where(where)
    .run()

  return db.select().from(skills).where(where).get()
})
