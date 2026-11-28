import { z } from 'zod';
import { AMENITIES, LISTING_STATUSES, PROPERTY_TYPES } from '@estatehub/shared';
import { parseSearchParams } from './properties.query';

const currentYear = new Date().getUTCFullYear();
const amenityLookup = new Map((AMENITIES as readonly string[]).map((a) => [a.toLowerCase(), a]));

const amenitiesSchema = z
  .array(z.string().trim().min(1).max(60))
  .max(40)
  .transform((list, ctx) => {
    const out: string[] = [];
    for (const raw of list) {
      const canonical = amenityLookup.get(raw.toLowerCase());
      if (!canonical) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Unknown amenity: ${raw}` });
        continue;
      }
      if (!out.includes(canonical)) out.push(canonical);
    }
    return out;
  });

export const addressSchema = z.object({
  street: z.string().trim().min(1).max(200),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  zip: z.string().trim().min(1).max(20),
  country: z.string().trim().min(2).max(60).default('US'),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const imageInputSchema = z.object({
  url: z.string().trim().url().max(2048),
  caption: z.string().trim().max(200).nullish(),
  order: z.number().int().min(0).max(1000).optional(),
});

const propertyBase = {
  title: z.string().trim().min(5).max(150),
  description: z.string().trim().min(20).max(10_000),
  propertyType: z.enum(PROPERTY_TYPES),
  listingType: z.enum(['sale', 'rent']),
  price: z.number().int().positive().max(1_000_000_000),
  bedrooms: z.number().int().min(0).max(100),
  bathrooms: z.number().min(0).max(100).multipleOf(0.5),
  areaSqft: z.number().int().positive().max(10_000_000),
  lotSizeSqft: z.number().int().positive().max(1_000_000_000).nullish(),
  yearBuilt: z.number().int().min(1600).max(currentYear + 5).nullish(),
  parkingSpaces: z.number().int().min(0).max(1000),
  amenities: amenitiesSchema,
  address: addressSchema,
  images: z.array(imageInputSchema).max(50),
  featured: z.boolean(),
};

export const createPropertySchema = z.object({
  ...propertyBase,
  bedrooms: propertyBase.bedrooms.default(0),
  bathrooms: propertyBase.bathrooms.default(0),
  parkingSpaces: propertyBase.parkingSpaces.default(0),
  amenities: amenitiesSchema.default([]),
  images: propertyBase.images.default([]),
  featured: propertyBase.featured.default(false),
  /** New listings may start as draft (default) or be published immediately. */
  status: z.enum(['draft', 'active']).default('draft'),
  /** Admin only: create on behalf of an agent (AgentProfile id). */
  agentId: z.string().min(1).optional(),
});

export const updatePropertySchema = z
  .object({
    ...propertyBase,
    address: addressSchema.partial(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field must be provided' });

export const setStatusSchema = z.object({
  status: z.enum(LISTING_STATUSES),
});

export const idParams = z.object({ id: z.string().min(1) });
export const idOrSlugParams = z.object({ idOrSlug: z.string().min(1).max(120) });

/** Raw query -> normalized PropertySearchParams (lenient; see parseSearchParams). */
export const searchQuerySchema = z.record(z.unknown()).transform((q) => parseSearchParams(q));

export const mineQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(LISTING_STATUSES).optional(),
  q: z.string().trim().max(200).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'area_desc', 'popular']).default('newest'),
});

export const featuredQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(24).default(8),
  listingType: z.enum(['sale', 'rent']).optional(),
});

export const similarQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(6),
});

export type CreatePropertyBody = z.infer<typeof createPropertySchema>;
export type UpdatePropertyBody = z.infer<typeof updatePropertySchema>;
export type MineQuery = z.infer<typeof mineQuerySchema>;
export type FeaturedQuery = z.infer<typeof featuredQuerySchema>;
