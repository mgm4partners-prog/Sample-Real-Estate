import { Prisma } from '@prisma/client';
import type {
  AgentProfile,
  Appointment,
  Favorite,
  Inquiry,
  Message,
  Notification,
  Property,
  PropertyImage,
  PropertySearchParams,
  Review,
  SavedSearch,
} from '@estatehub/shared';

/**
 * Prisma include/select fragments and row -> shared DTO mappers.
 * Every response in the domain modules goes through these functions so the
 * wire format stays aligned with `@estatehub/shared`.
 */

const iso = (d: Date): string => d.toISOString();
const isoOrNull = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

// ---------------------------------------------------------------------------
// Include fragments
// ---------------------------------------------------------------------------

export const agentUserSelect = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
  phone: true,
} satisfies Prisma.UserSelect;

export const agentProfileInclude = {
  user: { select: agentUserSelect },
  _count: { select: { properties: { where: { status: 'active' } } } },
} satisfies Prisma.AgentProfileInclude;

export const propertyInclude = {
  images: { orderBy: { order: 'asc' } },
  agent: { include: agentProfileInclude },
} satisfies Prisma.PropertyInclude;

/** Lighter include for list views where the full agent is not needed. */
export const propertyListInclude = {
  images: { orderBy: { order: 'asc' } },
} satisfies Prisma.PropertyInclude;

export const propertySummarySelect = {
  id: true,
  title: true,
  slug: true,
  price: true,
  images: { orderBy: { order: 'asc' }, take: 1 },
} satisfies Prisma.PropertySelect;

export const publicUserSelect = { id: true, name: true, avatarUrl: true } satisfies Prisma.UserSelect;

// ---------------------------------------------------------------------------
// Row types
// ---------------------------------------------------------------------------

export type AgentProfileRow = Prisma.AgentProfileGetPayload<{ include: typeof agentProfileInclude }>;
export type PropertyImageRow = Prisma.PropertyImageGetPayload<Record<string, never>>;
export type PropertyRow = Prisma.PropertyGetPayload<Record<string, never>> & {
  images?: PropertyImageRow[];
  agent?: AgentProfileRow | null;
};

// ---------------------------------------------------------------------------
// Mappers
// ---------------------------------------------------------------------------

export function toAgentProfileDto(row: AgentProfileRow): AgentProfile {
  return {
    id: row.id,
    userId: row.userId,
    user: {
      id: row.user.id,
      name: row.user.name,
      email: row.user.email,
      avatarUrl: row.user.avatarUrl,
      phone: row.user.phone,
    },
    agencyName: row.agencyName,
    licenseNumber: row.licenseNumber,
    yearsExperience: row.yearsExperience,
    specialties: row.specialties,
    serviceAreas: row.serviceAreas,
    rating: Math.round(row.rating * 100) / 100,
    reviewCount: row.reviewCount,
    listingCount: row._count?.properties ?? 0,
    verified: row.verified,
  };
}

export function toPropertyImageDto(row: PropertyImageRow): PropertyImage {
  return { id: row.id, url: row.url, caption: row.caption, order: row.order };
}

export function toPropertyDto(row: PropertyRow): Property {
  const dto: Property = {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    propertyType: row.propertyType,
    listingType: row.listingType,
    status: row.status,
    price: row.price,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    areaSqft: row.areaSqft,
    lotSizeSqft: row.lotSizeSqft,
    yearBuilt: row.yearBuilt,
    parkingSpaces: row.parkingSpaces,
    amenities: row.amenities,
    address: {
      street: row.street,
      city: row.city,
      state: row.state,
      zip: row.zip,
      country: row.country,
      lat: row.lat,
      lng: row.lng,
    },
    images: (row.images ?? []).slice().sort((a, b) => a.order - b.order).map(toPropertyImageDto),
    agentId: row.agentId,
    featured: row.featured,
    viewCount: row.viewCount,
    favoriteCount: row.favoriteCount,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
  if (row.agent) dto.agent = toAgentProfileDto(row.agent);
  return dto;
}

type PropertySummaryRow = Prisma.PropertyGetPayload<{ select: typeof propertySummarySelect }>;

export function toPropertySummaryDto(row: PropertySummaryRow): Pick<Property, 'id' | 'title' | 'slug' | 'price' | 'images'> {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    price: row.price,
    images: row.images.map(toPropertyImageDto),
  };
}

export function toFavoriteDto(
  row: Prisma.FavoriteGetPayload<Record<string, never>> & { property?: PropertyRow | null },
): Favorite {
  const dto: Favorite = {
    id: row.id,
    userId: row.userId,
    propertyId: row.propertyId,
    createdAt: iso(row.createdAt),
  };
  if (row.property) dto.property = toPropertyDto(row.property);
  return dto;
}

export function toSavedSearchDto(row: Prisma.SavedSearchGetPayload<Record<string, never>>): SavedSearch {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    params: jsonToSearchParams(row.params),
    alertsEnabled: row.alertsEnabled,
    createdAt: iso(row.createdAt),
  };
}

export function jsonToSearchParams(value: Prisma.JsonValue): PropertySearchParams {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as unknown as PropertySearchParams;
  return {};
}

export function toInquiryDto(
  row: Prisma.InquiryGetPayload<Record<string, never>> & { property?: PropertySummaryRow | null },
): Inquiry {
  const dto: Inquiry = {
    id: row.id,
    propertyId: row.propertyId,
    userId: row.userId,
    name: row.name,
    email: row.email,
    phone: row.phone,
    message: row.message,
    status: row.status,
    createdAt: iso(row.createdAt),
  };
  if (row.property) dto.property = toPropertySummaryDto(row.property);
  return dto;
}

export const appointmentInclude = {
  property: {
    select: { id: true, title: true, slug: true, street: true, city: true, state: true, zip: true, country: true, lat: true, lng: true },
  },
  buyer: { select: { id: true, name: true, email: true } },
} satisfies Prisma.AppointmentInclude;

export type AppointmentRow = Prisma.AppointmentGetPayload<{ include: typeof appointmentInclude }>;

export function toAppointmentDto(row: AppointmentRow): Appointment {
  const p = row.property;
  return {
    id: row.id,
    propertyId: row.propertyId,
    property: {
      id: p.id,
      title: p.title,
      slug: p.slug,
      address: { street: p.street, city: p.city, state: p.state, zip: p.zip, country: p.country, lat: p.lat, lng: p.lng },
    },
    buyerId: row.buyerId,
    buyer: { id: row.buyer.id, name: row.buyer.name, email: row.buyer.email },
    agentId: row.agentId,
    scheduledAt: iso(row.scheduledAt),
    durationMinutes: row.durationMinutes,
    status: row.status,
    notes: row.notes,
    createdAt: iso(row.createdAt),
  };
}

export function toMessageDto(row: Prisma.MessageGetPayload<Record<string, never>>): Message {
  return {
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    body: row.body,
    readAt: isoOrNull(row.readAt),
    createdAt: iso(row.createdAt),
  };
}

export function toReviewDto(
  row: Prisma.ReviewGetPayload<Record<string, never>> & { author?: { id: string; name: string; avatarUrl: string | null } | null },
): Review {
  const dto: Review = {
    id: row.id,
    agentId: row.agentId,
    authorId: row.authorId,
    rating: row.rating,
    comment: row.comment,
    createdAt: iso(row.createdAt),
  };
  if (row.author) dto.author = { id: row.author.id, name: row.author.name, avatarUrl: row.author.avatarUrl };
  return dto;
}

export function toNotificationDto(row: Prisma.NotificationGetPayload<Record<string, never>>): Notification {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    title: row.title,
    body: row.body,
    link: row.link,
    read: row.read,
    createdAt: iso(row.createdAt),
  };
}
