import { z } from 'zod'

const idSchema = z.string().trim().min(1).max(80).regex(/^[A-Za-z0-9_-]+$/, 'ID 只能包含字母、数字、下划线和连字符')
const optionalText = (maximum: number) => z.string().trim().max(maximum).optional().transform((value) => value || undefined)

export const clothingCategorySchema = z.enum(['TOP', 'BOTTOM', 'SHOES', 'HAT'])
export const seasonSchema = z.enum(['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'])
export const storageStatusSchema = z.enum(['ACTIVE', 'STORED', 'LAUNDRY', 'REPAIR', 'RETIRED', 'DONATED'])

export const memberInputSchema = z.object({
  id: idSchema.optional(),
  name: z.string().trim().min(1, '成员名称不能为空').max(80),
  avatarId: idSchema.optional().nullable(),
}).strict()

export const clothingInputSchema = z.object({
  id: idSchema.optional(),
  name: z.string().trim().min(1, '名称不能为空').max(120),
  category: clothingCategorySchema,
  color: optionalText(60),
  seasons: z.array(seasonSchema).max(4).default([]),
  styleTags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  imageUrl: z.string().max(14_000_000).optional(),
  notes: optionalText(1_000),
  memberId: idSchema.optional().nullable(),
  storageStatus: storageStatusSchema.default('ACTIVE'),
  storageLocation: optionalText(120),
}).strict()

export const avatarInputSchema = z.object({
  id: idSchema.optional(),
  name: optionalText(120),
  imageUrl: z.string().min(1, '头像图片不能为空').max(14_000_000),
}).strict()

const placementSchema = z.object({
  clothingItemId: idSchema,
  x: z.number().finite().min(-1).max(2),
  y: z.number().finite().min(-1).max(2),
  scale: z.number().finite().min(0.1).max(4),
  rotation: z.number().finite().min(-180).max(180),
  zIndex: z.number().int().min(0).max(1_000),
})

const outfitObjectSchema = z.object({
  id: idSchema.optional(),
  name: z.string().trim().min(1, '套装名称不能为空').max(120),
  description: optionalText(1_000),
  thumbnailUrl: z.string().max(14_000_000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  avatarId: idSchema.optional().nullable(),
  memberId: idSchema.optional().nullable(),
  items: z.array(placementSchema).max(100).default([]),
}).strict()

function ensureUniquePlacements<T extends { items: { clothingItemId: string }[] }>(schema: z.ZodType<T>) {
  return schema.superRefine((outfit, ctx) => {
  const itemIds = new Set<string>()
  outfit.items.forEach((item, index) => {
    if (itemIds.has(item.clothingItemId)) {
      ctx.addIssue({ code: 'custom', path: ['items', index, 'clothingItemId'], message: '同一件衣物不能重复加入套装' })
    }
    itemIds.add(item.clothingItemId)
  })
  })
}

export const outfitInputSchema = ensureUniquePlacements(outfitObjectSchema)
export const outfitUpdateSchema = ensureUniquePlacements(outfitObjectSchema.omit({ id: true }))
