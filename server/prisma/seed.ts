/* eslint-disable no-console */
/**
 * Deterministic development seed.
 *
 *   npm run seed            (or: npx prisma db seed)
 *
 * Every value comes from a seeded PRNG, so two runs produce identical data
 * (ids, names, prices, coordinates...). Dates are anchored to SEED_NOW
 * (ISO date, defaults to the start of the current UTC day) so that upcoming
 * appointments and the "last 30 days" view chart always look alive.
 *
 * All people, emails (@example.com) and phone numbers (555-01xx) are fictional.
 * Every account uses the password in SEED_PASSWORD (default "Password123!").
 */
import { Prisma, PrismaClient, type ListingStatus, type ListingType, type PropertyType } from '@prisma/client';
import { AMENITIES } from '@estatehub/shared';
import { hashPassword } from '../src/lib/password';
import { slugify } from '../src/lib/slugify';

const prisma = new PrismaClient();

const SEED = Number(process.env.SEED ?? 20240601);
const PASSWORD = process.env.SEED_PASSWORD ?? 'Password123!';
const NOW = process.env.SEED_NOW
  ? new Date(process.env.SEED_NOW)
  : new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()));

const COUNTS = { agents: 20, buyers: 50, properties: 300 } as const;
const DAY = 86_400_000;
const CHUNK = 1_000;

// ---------------------------------------------------------------------------
// Seeded PRNG (mulberry32) and helpers
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(SEED);
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const float = (min: number, max: number) => rand() * (max - min) + min;
const chance = (p: number) => rand() < p;
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)];
const pad = (n: number, width = 3) => String(n).padStart(width, '0');

function sample<T>(list: readonly T[], n: number): T[] {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.max(0, Math.min(n, copy.length)));
}

function weighted<T>(entries: ReadonlyArray<readonly [T, number]>): T {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [value, w] of entries) {
    r -= w;
    if (r <= 0) return value;
  }
  return entries[entries.length - 1][0];
}

const daysAgo = (d: number, extraMs = 0) => new Date(NOW.getTime() - d * DAY + extraMs);
const roundTo = (n: number, step: number) => Math.round(n / step) * step;

async function inChunks<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < rows.length; i += CHUNK) await insert(rows.slice(i, i + CHUNK));
}

// ---------------------------------------------------------------------------
// Reference data (fictional people; real US city centers for map realism)
// ---------------------------------------------------------------------------

interface City {
  name: string;
  state: string;
  lat: number;
  lng: number;
  zipPrefix: string;
  areaCode: string;
  /** Typical sale price per sqft in USD. */
  ppsf: number;
  neighborhoods: string[];
}

const CITIES: City[] = [
  { name: 'Austin', state: 'TX', lat: 30.2672, lng: -97.7431, zipPrefix: '787', areaCode: '512', ppsf: 330, neighborhoods: ['Downtown', 'Zilker', 'Mueller', 'East Austin', 'Hyde Park'] },
  { name: 'Denver', state: 'CO', lat: 39.7392, lng: -104.9903, zipPrefix: '802', areaCode: '303', ppsf: 360, neighborhoods: ['LoDo', 'Highlands', 'Capitol Hill', 'Washington Park', 'RiNo'] },
  { name: 'Seattle', state: 'WA', lat: 47.6062, lng: -122.3321, zipPrefix: '981', areaCode: '206', ppsf: 520, neighborhoods: ['Capitol Hill', 'Ballard', 'Fremont', 'Queen Anne', 'Columbia City'] },
  { name: 'Portland', state: 'OR', lat: 45.5152, lng: -122.6784, zipPrefix: '972', areaCode: '503', ppsf: 340, neighborhoods: ['Pearl District', 'Alberta Arts', 'Sellwood', 'Hawthorne', 'Laurelhurst'] },
  { name: 'Phoenix', state: 'AZ', lat: 33.4484, lng: -112.074, zipPrefix: '850', areaCode: '602', ppsf: 270, neighborhoods: ['Arcadia', 'Roosevelt Row', 'Biltmore', 'Ahwatukee', 'Encanto'] },
  { name: 'Nashville', state: 'TN', lat: 36.1627, lng: -86.7816, zipPrefix: '372', areaCode: '615', ppsf: 300, neighborhoods: ['The Gulch', 'East Nashville', '12 South', 'Germantown', 'Sylvan Park'] },
  { name: 'Raleigh', state: 'NC', lat: 35.7796, lng: -78.6382, zipPrefix: '276', areaCode: '919', ppsf: 240, neighborhoods: ['Oakwood', 'Five Points', 'North Hills', 'Glenwood South', 'Cameron Village'] },
  { name: 'Atlanta', state: 'GA', lat: 33.749, lng: -84.388, zipPrefix: '303', areaCode: '404', ppsf: 260, neighborhoods: ['Midtown', 'Inman Park', 'Virginia-Highland', 'Buckhead', 'Grant Park'] },
  { name: 'Miami', state: 'FL', lat: 25.7617, lng: -80.1918, zipPrefix: '331', areaCode: '305', ppsf: 480, neighborhoods: ['Brickell', 'Coconut Grove', 'Wynwood', 'Edgewater', 'Little Havana'] },
  { name: 'Chicago', state: 'IL', lat: 41.8781, lng: -87.6298, zipPrefix: '606', areaCode: '312', ppsf: 280, neighborhoods: ['Lincoln Park', 'Wicker Park', 'River North', 'Logan Square', 'Hyde Park'] },
  { name: 'Boston', state: 'MA', lat: 42.3601, lng: -71.0589, zipPrefix: '021', areaCode: '617', ppsf: 620, neighborhoods: ['Back Bay', 'South End', 'Beacon Hill', 'Jamaica Plain', 'Charlestown'] },
  { name: 'San Diego', state: 'CA', lat: 32.7157, lng: -117.1611, zipPrefix: '921', areaCode: '619', ppsf: 600, neighborhoods: ['North Park', 'La Jolla', 'Little Italy', 'Pacific Beach', 'Mission Hills'] },
  { name: 'Minneapolis', state: 'MN', lat: 44.9778, lng: -93.265, zipPrefix: '554', areaCode: '612', ppsf: 230, neighborhoods: ['Uptown', 'North Loop', 'Linden Hills', 'Northeast', 'Longfellow'] },
  { name: 'Salt Lake City', state: 'UT', lat: 40.7608, lng: -111.891, zipPrefix: '841', areaCode: '801', ppsf: 310, neighborhoods: ['Sugar House', 'The Avenues', 'Liberty Wells', 'Capitol Hill', 'Marmalade'] },
  { name: 'Charlotte', state: 'NC', lat: 35.2271, lng: -80.8431, zipPrefix: '282', areaCode: '704', ppsf: 250, neighborhoods: ['South End', 'Dilworth', 'Plaza Midwood', 'NoDa', 'Myers Park'] },
];

const FIRST_NAMES = [
  'Avery', 'Jordan', 'Riley', 'Morgan', 'Casey', 'Taylor', 'Quinn', 'Harper', 'Rowan', 'Elliot',
  'Sage', 'Parker', 'Reese', 'Emerson', 'Finley', 'Hayden', 'Kendall', 'Logan', 'Marlowe', 'Peyton',
  'Blake', 'Cameron', 'Dakota', 'Ellis', 'Frankie', 'Gray', 'Hollis', 'Indy', 'Jules', 'Kai',
];
const LAST_NAMES = [
  'Sample', 'Testwell', 'Placeholder', 'Demo', 'Fictive', 'Example', 'Mockley', 'Stubbs', 'Fakeworth', 'Lorem',
  'Ipsum', 'Dummyfield', 'Notreal', 'Specimen', 'Prototype', 'Draftsman', 'Templeton', 'Pseudonym', 'Madeup', 'Imaginary',
];
const AGENCY_WORDS = ['Keystone', 'Bluebird', 'Summit', 'Harbor', 'Cedar', 'Lantern', 'Northstar', 'Meridian', 'Willow', 'Granite'];
const AGENCY_SUFFIX = ['Realty', 'Homes', 'Property Group', 'Real Estate', 'Partners'];
const SPECIALTIES = [
  'First-time buyers', 'Luxury homes', 'Condos', 'Investment properties', 'Relocation', 'New construction',
  'Rentals', 'Commercial', 'Downsizing', 'Historic homes', 'Waterfront', 'Land & lots',
];
const STREET_NAMES = [
  'Maple', 'Oak', 'Cedar', 'Elm', 'Willow', 'Birch', 'Aspen', 'Juniper', 'Magnolia', 'Spruce',
  'Hillcrest', 'Lakeview', 'Sunset', 'Ridgeway', 'Meadow', 'Park', 'River', 'Highland', 'Orchard', 'Prairie',
];
const STREET_SUFFIX = ['St', 'Ave', 'Blvd', 'Ln', 'Dr', 'Ct', 'Way', 'Pl'];
const STYLE_WORDS: Record<PropertyType, string[]> = {
  house: ['Craftsman', 'Colonial', 'Ranch', 'Modern Farmhouse', 'Bungalow', 'Mid-Century Home', 'Tudor'],
  apartment: ['Loft', 'Apartment', 'Flat', 'Studio Loft', 'Garden Apartment'],
  condo: ['Condo', 'Penthouse Condo', 'Corner Condo', 'High-Rise Condo'],
  townhouse: ['Townhome', 'Row House', 'End-Unit Townhouse', 'Brownstone'],
  land: ['Building Lot', 'Acreage', 'Buildable Parcel'],
  commercial: ['Retail Space', 'Office Suite', 'Mixed-Use Building', 'Storefront'],
};
const ADJECTIVES = ['Sunny', 'Spacious', 'Renovated', 'Charming', 'Modern', 'Bright', 'Updated', 'Quiet', 'Stylish', 'Light-Filled'];
const HIGHLIGHTS = [
  'an open-concept kitchen with quartz counters',
  'oversized windows that flood the living room with light',
  'a primary suite with a walk-in closet',
  'refinished hardwood floors throughout',
  'a private backyard ideal for entertaining',
  'energy-efficient appliances and smart thermostat',
  'a sun-drenched reading nook',
  'custom built-in shelving',
  'a spa-like bathroom with soaking tub',
  'a covered patio and low-maintenance landscaping',
];
const MESSAGES_FROM_BUYER = [
  'Hi! Is this home still available? I would love to schedule a viewing.',
  'Could you tell me more about the HOA fees and what they cover?',
  'Are pets allowed? We have a small, well-behaved dog.',
  'What is the earliest move-in date?',
  'Has the seller received any offers yet?',
  'Is there any flexibility on the price?',
  'How old are the roof and the HVAC system?',
];
const MESSAGES_FROM_AGENT = [
  'Thanks for reaching out! Yes, it is still available. When works for you?',
  'Great question, I will check with the seller and get back to you today.',
  'Happy to help. I can do a showing this weekend if that suits you.',
  'The HOA covers water, trash, and exterior maintenance.',
  'Pets are welcome with a small deposit.',
];

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

const usedNames = new Set<string>();
function personName(): string {
  for (let i = 0; i < 100; i++) {
    const name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return name;
    }
  }
  return `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)} ${usedNames.size}`;
}

/** Fictional NANP numbers: 555-0100 through 555-0199 are reserved for fiction. */
const phone = (areaCode: string) => `(${areaCode}) 555-01${pad(int(0, 99), 2)}`;

function jitterCoord(city: City): { lat: number; lng: number } {
  // ~ up to 12 km from the city center, biased toward the core.
  const r = Math.pow(rand(), 1.5) * 0.11;
  const theta = rand() * Math.PI * 2;
  const lat = city.lat + r * Math.sin(theta);
  const lng = city.lng + (r * Math.cos(theta)) / Math.cos((city.lat * Math.PI) / 180);
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

interface Shape {
  propertyType: PropertyType;
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  lotSizeSqft: number | null;
  parkingSpaces: number;
  yearBuilt: number | null;
}

function shapeFor(propertyType: PropertyType): Shape {
  switch (propertyType) {
    case 'house': {
      const bedrooms = int(2, 6);
      return {
        propertyType,
        bedrooms,
        bathrooms: Math.max(1, bedrooms - int(0, 2)) + (chance(0.5) ? 0.5 : 0),
        areaSqft: roundTo(bedrooms * float(450, 750), 10),
        lotSizeSqft: roundTo(float(4_000, 16_000), 50),
        parkingSpaces: int(1, 3),
        yearBuilt: int(1925, 2023),
      };
    }
    case 'townhouse': {
      const bedrooms = int(2, 4);
      return {
        propertyType,
        bedrooms,
        bathrooms: bedrooms - 1 + 0.5 + (chance(0.4) ? 0.5 : 0),
        areaSqft: roundTo(bedrooms * float(450, 600), 10),
        lotSizeSqft: roundTo(float(1_200, 3_000), 50),
        parkingSpaces: int(1, 2),
        yearBuilt: int(1960, 2024),
      };
    }
    case 'condo':
    case 'apartment': {
      const bedrooms = int(0, 3);
      return {
        propertyType,
        bedrooms,
        bathrooms: Math.max(1, bedrooms) + (chance(0.25) ? 0.5 : 0),
        areaSqft: roundTo(float(450, 650) + bedrooms * float(300, 450), 10),
        lotSizeSqft: null,
        parkingSpaces: int(0, 2),
        yearBuilt: int(1950, 2024),
      };
    }
    case 'land':
      return {
        propertyType,
        bedrooms: 0,
        bathrooms: 0,
        areaSqft: roundTo(float(5_000, 90_000), 100),
        lotSizeSqft: null,
        parkingSpaces: 0,
        yearBuilt: null,
      };
    case 'commercial':
    default:
      return {
        propertyType,
        bedrooms: 0,
        bathrooms: int(1, 4),
        areaSqft: roundTo(float(1_200, 12_000), 50),
        lotSizeSqft: roundTo(float(3_000, 30_000), 100),
        parkingSpaces: int(2, 30),
        yearBuilt: int(1940, 2022),
      };
  }
}

function priceFor(shape: Shape, city: City, listingType: ListingType): number {
  const typeFactor: Record<PropertyType, number> = {
    house: 1,
    townhouse: 0.95,
    condo: 1.05,
    apartment: 0.95,
    land: 0.06,
    commercial: 0.85,
  };
  const ageFactor = shape.yearBuilt ? 0.85 + Math.min(0.3, (shape.yearBuilt - 1925) / 330) : 1;
  const sale = shape.areaSqft * city.ppsf * typeFactor[shape.propertyType] * ageFactor * float(0.85, 1.2);
  if (listingType === 'sale') return roundTo(Math.max(sale, 60_000), 1_000);
  // Rule-of-thumb monthly rent of ~0.45-0.6% of value.
  return roundTo(Math.max(sale * float(0.0045, 0.006), 850), 25);
}

function describe(shape: Shape, city: City, neighborhood: string, amenities: string[], listingType: ListingType): string {
  const lines: string[] = [];
  if (shape.propertyType === 'land') {
    lines.push(
      `A rare ${shape.areaSqft.toLocaleString('en-US')} sq ft parcel in ${neighborhood}, ${city.name}, ready for your vision.`,
      'Utilities are available at the street and the lot has been surveyed.',
    );
  } else if (shape.propertyType === 'commercial') {
    lines.push(
      `${shape.areaSqft.toLocaleString('en-US')} sq ft of flexible commercial space in the heart of ${neighborhood}.`,
      `Excellent visibility, ${shape.parkingSpaces} parking spaces, and steady foot traffic.`,
    );
  } else {
    const beds = shape.bedrooms === 0 ? 'studio' : `${shape.bedrooms}-bedroom`;
    lines.push(
      `Welcome home to this ${beds}, ${shape.bathrooms}-bath ${shape.propertyType} in ${neighborhood}, ${city.name}.`,
      `Highlights include ${pick(HIGHLIGHTS)} and ${pick(HIGHLIGHTS)}.`,
    );
    if (shape.yearBuilt) lines.push(`Built in ${shape.yearBuilt} and thoughtfully maintained.`);
  }
  if (amenities.length) lines.push(`Amenities: ${amenities.slice(0, 6).join(', ')}.`);
  lines.push(
    listingType === 'rent'
      ? 'Available for a 12-month lease. Schedule a tour today!'
      : `Close to parks, dining, and transit in ${city.name}. Schedule your private showing today!`,
  );
  return lines.join(' ');
}

function titleFor(shape: Shape, neighborhood: string): string {
  const style = pick(STYLE_WORDS[shape.propertyType]);
  const beds = shape.bedrooms > 0 ? `${shape.bedrooms}BR ` : '';
  return `${pick(ADJECTIVES)} ${beds}${style} in ${neighborhood}`;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function wipe(): Promise<void> {
  // Children first; most relations cascade but explicit order keeps it fast and obvious.
  await prisma.$transaction([
    prisma.notification.deleteMany(),
    prisma.message.deleteMany(),
    prisma.conversationParticipant.deleteMany(),
    prisma.conversation.deleteMany(),
    prisma.review.deleteMany(),
    prisma.appointment.deleteMany(),
    prisma.inquiry.deleteMany(),
    prisma.savedSearch.deleteMany(),
    prisma.favorite.deleteMany(),
    prisma.propertyView.deleteMany(),
    prisma.propertyImage.deleteMany(),
    prisma.property.deleteMany(),
    prisma.agentProfile.deleteMany(),
    prisma.passwordResetToken.deleteMany(),
    prisma.refreshToken.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

async function main(): Promise<void> {
  const started = Date.now();
  console.log(`Seeding EstateHub (seed=${SEED}, now=${NOW.toISOString()})`);
  await wipe();

  const passwordHash = await hashPassword(PASSWORD, 10);

  // ---- Users -------------------------------------------------------------
  const users: Prisma.UserCreateManyInput[] = [];
  users.push({
    id: 'usr_admin',
    email: 'admin@example.com',
    passwordHash,
    name: 'Ada Admin',
    role: 'admin',
    phone: '(555) 555-0100',
    createdAt: daysAgo(400),
  });

  interface AgentSeed {
    userId: string;
    profileId: string;
    home: City;
    areas: City[];
  }
  const agents: AgentSeed[] = [];
  const profiles: Prisma.AgentProfileCreateManyInput[] = [];
  for (let i = 1; i <= COUNTS.agents; i++) {
    const home = CITIES[(i - 1) % CITIES.length];
    const extra = sample(CITIES.filter((c) => c !== home), int(0, 2));
    const name = personName();
    const userId = `usr_agent_${pad(i, 2)}`;
    const profileId = `agt_${pad(i, 2)}`;
    users.push({
      id: userId,
      email: `agent${pad(i, 2)}@example.com`,
      passwordHash,
      name,
      role: 'agent',
      phone: phone(home.areaCode),
      avatarUrl: `https://picsum.photos/seed/agent-${pad(i, 2)}/400/400`,
      bio: `${name.split(' ')[0]} has helped families buy and sell homes across ${home.name} for over a decade.`,
      createdAt: daysAgo(int(200, 720)),
    });
    profiles.push({
      id: profileId,
      userId,
      agencyName: `${pick(AGENCY_WORDS)} ${pick(AGENCY_SUFFIX)}`,
      licenseNumber: `${home.state}-${pad(100000 + i * 7919, 6)}`,
      yearsExperience: int(1, 28),
      specialties: sample(SPECIALTIES, int(2, 4)),
      serviceAreas: [home, ...extra].map((c) => c.name),
      verified: chance(0.75),
    });
    agents.push({ userId, profileId, home, areas: [home, ...extra] });
  }

  const buyerIds: string[] = [];
  const buyerNames = new Map<string, string>();
  for (let i = 1; i <= COUNTS.buyers; i++) {
    const id = `usr_buyer_${pad(i, 2)}`;
    const name = personName();
    const city = pick(CITIES);
    users.push({
      id,
      email: `buyer${pad(i, 2)}@example.com`,
      passwordHash,
      name,
      role: 'buyer',
      phone: chance(0.7) ? phone(city.areaCode) : null,
      createdAt: daysAgo(int(1, 360)),
    });
    buyerIds.push(id);
    buyerNames.set(id, name);
  }
  await prisma.user.createMany({ data: users });
  await prisma.agentProfile.createMany({ data: profiles });
  console.log(`  users: ${users.length} (${COUNTS.agents} agents, ${COUNTS.buyers} buyers)`);

  // ---- Properties ----------------------------------------------------------
  const properties: Prisma.PropertyCreateManyInput[] = [];
  const images: Prisma.PropertyImageCreateManyInput[] = [];
  const slugs = new Set<string>();
  const amenityPool = AMENITIES as readonly string[];

  for (let i = 1; i <= COUNTS.properties; i++) {
    const agent = agents[(i - 1) % agents.length];
    const city = chance(0.75) ? agent.home : pick(agent.areas);
    const neighborhood = pick(city.neighborhoods);
    const propertyType = weighted<PropertyType>([
      ['house', 40],
      ['condo', 18],
      ['apartment', 18],
      ['townhouse', 14],
      ['land', 5],
      ['commercial', 5],
    ]);
    const listingType: ListingType =
      propertyType === 'land' ? 'sale' : propertyType === 'apartment' ? (chance(0.7) ? 'rent' : 'sale') : chance(0.2) ? 'rent' : 'sale';
    const status = weighted<ListingStatus>([
      ['active', 80],
      ['pending', 7],
      [listingType === 'sale' ? 'sold' : 'rented', 5],
      ['draft', 5],
      ['archived', 3],
    ]);
    const shape = shapeFor(propertyType);
    const amenities = propertyType === 'land' ? sample(['Mountain View', 'Waterfront'], int(0, 1)) : sample(amenityPool, int(3, 9));
    const title = titleFor(shape, neighborhood);

    let slug = slugify(`${title} ${city.name}`);
    if (slugs.has(slug)) slug = `${slug}-${i}`;
    slugs.add(slug);

    const id = `prop_${pad(i)}`;
    const createdAt = daysAgo(int(2, 240), int(0, DAY - 1));
    const { lat, lng } = jitterCoord(city);
    properties.push({
      id,
      slug,
      title,
      description: describe(shape, city, neighborhood, amenities, listingType),
      propertyType,
      listingType,
      status,
      price: priceFor(shape, city, listingType),
      bedrooms: shape.bedrooms,
      bathrooms: shape.bathrooms,
      areaSqft: shape.areaSqft,
      lotSizeSqft: shape.lotSizeSqft,
      yearBuilt: shape.yearBuilt,
      parkingSpaces: shape.parkingSpaces,
      amenities,
      street: `${int(100, 9899)} ${pick(STREET_NAMES)} ${pick(STREET_SUFFIX)}`,
      city: city.name,
      state: city.state,
      zip: `${city.zipPrefix}${pad(int(1, 99), 2)}`,
      country: 'US',
      lat,
      lng,
      agentId: agent.profileId,
      featured: status === 'active' && chance(0.08),
      viewCount: 0,
      favoriteCount: 0,
      publishedAt: status === 'draft' ? null : new Date(createdAt.getTime() + int(0, 3) * DAY),
      createdAt,
      updatedAt: status === 'sold' || status === 'rented' ? daysAgo(int(1, 120)) : new Date(createdAt.getTime() + int(0, 20) * DAY),
    });

    const imageCount = int(4, 8);
    for (let n = 1; n <= imageCount; n++) {
      images.push({
        id: `img_${pad(i)}_${n}`,
        propertyId: id,
        url: `https://picsum.photos/seed/${slug}-${n}/1200/800`,
        caption: n === 1 ? 'Front exterior' : null,
        order: n - 1,
      });
    }
  }

  const visible = properties.filter((p) => p.status !== 'draft' && p.status !== 'archived');
  const active = properties.filter((p) => p.status === 'active');

  // ---- Views (last 30 days drive the dashboard chart) ------------------------
  const views: Prisma.PropertyViewCreateManyInput[] = [];
  const viewCounts = new Map<string, number>();
  for (const p of visible) {
    const recent = p.status === 'active' ? int(0, 45) : int(0, 8);
    for (let v = 0; v < recent; v++) {
      views.push({
        propertyId: p.id!,
        userId: chance(0.35) ? pick(buyerIds) : null,
        ipHash: chance(0.65) ? pad(int(0, 99_999_999), 8) : null,
        viewedAt: daysAgo(int(0, 29), -int(0, DAY - 1)),
      });
    }
    // Older traffic exists only as the denormalized counter.
    viewCounts.set(p.id!, recent + int(10, 400));
  }

  // ---- Favorites -------------------------------------------------------------
  const favorites: Prisma.FavoriteCreateManyInput[] = [];
  const favoriteCounts = new Map<string, number>();
  for (const buyerId of buyerIds) {
    for (const p of sample(visible, int(2, 12))) {
      favorites.push({ userId: buyerId, propertyId: p.id!, createdAt: daysAgo(int(0, 60)) });
      favoriteCounts.set(p.id!, (favoriteCounts.get(p.id!) ?? 0) + 1);
    }
  }
  for (const p of properties) {
    p.viewCount = viewCounts.get(p.id!) ?? int(0, 5);
    p.favoriteCount = favoriteCounts.get(p.id!) ?? 0;
  }

  await inChunks(properties, (data) => prisma.property.createMany({ data }));
  await inChunks(images, (data) => prisma.propertyImage.createMany({ data }));
  await inChunks(views, (data) => prisma.propertyView.createMany({ data }));
  await inChunks(favorites, (data) => prisma.favorite.createMany({ data }));
  console.log(`  properties: ${properties.length} (${active.length} active), images: ${images.length}`);
  console.log(`  views: ${views.length}, favorites: ${favorites.length}`);

  // ---- Inquiries -------------------------------------------------------------
  const inquiries: Prisma.InquiryCreateManyInput[] = [];
  const contacted = new Map<string, Set<string>>(); // agentProfileId -> buyer ids who reached out
  const agentOf = new Map(properties.map((p) => [p.id!, p.agentId]));
  for (let i = 1; i <= 400; i++) {
    const p = pick(active.length ? active : visible);
    const fromBuyer = chance(0.7);
    const buyerId = fromBuyer ? pick(buyerIds) : null;
    const name = buyerId ? buyerNames.get(buyerId)! : `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`;
    const age = int(0, 90);
    inquiries.push({
      id: `inq_${pad(i)}`,
      propertyId: p.id!,
      userId: buyerId,
      name,
      email: buyerId ? `${buyerId.replace('usr_buyer_', 'buyer')}@example.com` : `lead${pad(i)}@example.com`,
      phone: chance(0.5) ? phone(pick(CITIES).areaCode) : null,
      message: pick(MESSAGES_FROM_BUYER),
      status: age < 7 ? weighted([['new', 70], ['contacted', 25], ['closed', 5]] as const) : weighted([['new', 15], ['contacted', 45], ['closed', 40]] as const),
      createdAt: daysAgo(age, -int(0, DAY - 1)),
    });
    if (buyerId) {
      const agentId = agentOf.get(p.id!)!;
      if (!contacted.has(agentId)) contacted.set(agentId, new Set());
      contacted.get(agentId)!.add(buyerId);
    }
  }
  await inChunks(inquiries, (data) => prisma.inquiry.createMany({ data }));
  console.log(`  inquiries: ${inquiries.length}`);

  // ---- Appointments (no double-booking per agent or buyer) -------------------
  const appointments: Prisma.AppointmentCreateManyInput[] = [];
  const busy = new Set<string>();
  let attempts = 0;
  while (appointments.length < 180 && attempts < 2_000) {
    attempts++;
    const p = pick(active);
    const buyerId = pick(buyerIds);
    const dayOffset = int(-45, 21);
    const slot = int(0, 17); // 09:00..17:30 UTC in 30-minute steps
    const scheduledAt = new Date(NOW.getTime() + dayOffset * DAY + (9 * 60 + slot * 30) * 60_000);
    const keyA = `${p.agentId}|${scheduledAt.getTime()}`;
    const keyB = `${buyerId}|${scheduledAt.getTime()}`;
    if (busy.has(keyA) || busy.has(keyB)) continue;
    busy.add(keyA);
    busy.add(keyB);
    const past = dayOffset < 0;
    appointments.push({
      id: `apt_${pad(appointments.length + 1)}`,
      propertyId: p.id!,
      buyerId,
      agentId: p.agentId,
      scheduledAt,
      durationMinutes: chance(0.8) ? 30 : 60,
      status: past
        ? weighted([['completed', 75], ['cancelled', 25]] as const)
        : weighted([['requested', 45], ['confirmed', 45], ['cancelled', 10]] as const),
      notes: chance(0.4) ? pick(['Bringing my partner along.', 'Interested in the backyard.', 'Pre-approved buyer.', 'Running 5 minutes late is possible.']) : null,
      createdAt: new Date(scheduledAt.getTime() - int(2, 14) * DAY),
    });
    if (!contacted.has(p.agentId)) contacted.set(p.agentId, new Set());
    contacted.get(p.agentId)!.add(buyerId);
  }
  // Slot overlap for 60-minute bookings: drop any 30-minute neighbour the longer one would cover.
  const filteredAppointments = appointments.filter((a, idx) => {
    return !appointments.some(
      (b, j) =>
        j < idx &&
        b.agentId === a.agentId &&
        b.status !== 'cancelled' &&
        a.status !== 'cancelled' &&
        Math.abs(new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime()) <
          Math.max(a.durationMinutes ?? 30, b.durationMinutes ?? 30) * 60_000,
    );
  });
  await prisma.appointment.createMany({ data: filteredAppointments });
  console.log(`  appointments: ${filteredAppointments.length}`);

  // ---- Reviews (only from buyers who interacted with the agent) --------------
  const reviews: Prisma.ReviewCreateManyInput[] = [];
  const ratingAgg = new Map<string, { sum: number; count: number }>();
  for (const agent of agents) {
    const eligible = Array.from(contacted.get(agent.profileId) ?? []);
    for (const authorId of sample(eligible, int(0, Math.min(12, eligible.length)))) {
      const rating = weighted([[5, 55], [4, 30], [3, 10], [2, 3], [1, 2]] as const);
      reviews.push({
        agentId: agent.profileId,
        authorId,
        rating,
        comment:
          rating >= 4
            ? pick([
                'Responsive, knowledgeable, and never pushy. Highly recommend!',
                'Made our first home purchase painless. Great negotiator.',
                'Knew the neighborhood inside and out. Five stars.',
                'Always available for questions, even on weekends.',
              ])
            : pick([
                'Helpful overall but communication could be faster.',
                'Decent experience, a few scheduling hiccups along the way.',
                'Not the best fit for us, but professional throughout.',
              ]),
        createdAt: daysAgo(int(1, 300)),
      });
      const agg = ratingAgg.get(agent.profileId) ?? { sum: 0, count: 0 };
      agg.sum += rating;
      agg.count += 1;
      ratingAgg.set(agent.profileId, agg);
    }
  }
  await prisma.review.createMany({ data: reviews });
  await prisma.$transaction(
    agents.map((a) => {
      const agg = ratingAgg.get(a.profileId);
      return prisma.agentProfile.update({
        where: { id: a.profileId },
        data: {
          rating: agg ? Math.round((agg.sum / agg.count) * 100) / 100 : 0,
          reviewCount: agg?.count ?? 0,
        },
      });
    }),
  );
  console.log(`  reviews: ${reviews.length}`);

  // ---- Conversations ---------------------------------------------------------
  let messageCount = 0;
  for (let i = 1; i <= 60; i++) {
    const p = pick(active);
    const agent = agents.find((a) => a.profileId === p.agentId)!;
    const buyerId = pick(buyerIds);
    const start = daysAgo(int(1, 40));
    const n = int(2, 6);
    const msgs: Prisma.MessageCreateManyConversationInput[] = [];
    for (let m = 0; m < n; m++) {
      const fromBuyer = m % 2 === 0;
      msgs.push({
        id: `msg_${pad(i)}_${m}`,
        senderId: fromBuyer ? buyerId : agent.userId,
        body: fromBuyer ? pick(MESSAGES_FROM_BUYER) : pick(MESSAGES_FROM_AGENT),
        createdAt: new Date(start.getTime() + m * int(10, 600) * 60_000),
      });
    }
    const last = msgs[msgs.length - 1].createdAt as Date;
    const buyerReadAll = chance(0.6);
    await prisma.conversation.create({
      data: {
        id: `cnv_${pad(i)}`,
        propertyId: p.id,
        createdAt: start,
        updatedAt: last,
        participants: {
          create: [
            { userId: buyerId, lastReadAt: buyerReadAll ? last : start, joinedAt: start },
            { userId: agent.userId, lastReadAt: chance(0.5) ? last : start, joinedAt: start },
          ],
        },
        messages: { createMany: { data: msgs } },
      },
    });
    messageCount += msgs.length;
  }
  console.log(`  conversations: 60, messages: ${messageCount}`);

  // ---- Saved searches & notifications ----------------------------------------
  const savedSearches: Prisma.SavedSearchCreateManyInput[] = [];
  for (const buyerId of sample(buyerIds, 30)) {
    const city = pick(CITIES);
    const maxPrice = roundTo(city.ppsf * float(1_200, 2_800), 25_000);
    savedSearches.push({
      userId: buyerId,
      name: `${city.name} under $${Math.round(maxPrice / 1000)}k`,
      params: { city: city.name, state: city.state, listingType: 'sale', maxPrice, minBeds: int(1, 3) },
      alertsEnabled: chance(0.8),
      createdAt: daysAgo(int(1, 90)),
    });
  }
  await prisma.savedSearch.createMany({ data: savedSearches });

  const notifications: Prisma.NotificationCreateManyInput[] = [];
  for (const inq of inquiries.slice(0, 120)) {
    const agentId = agentOf.get(inq.propertyId)!;
    const agent = agents.find((a) => a.profileId === agentId)!;
    notifications.push({
      userId: agent.userId,
      type: 'inquiry',
      title: 'New inquiry received',
      body: `${inq.name} asked: ${inq.message}`,
      link: `/dashboard/inquiries?highlight=${inq.id}`,
      read: inq.status !== 'new',
      createdAt: inq.createdAt as Date,
    });
  }
  for (const buyerId of buyerIds) {
    notifications.push({
      userId: buyerId,
      type: 'system',
      title: 'Welcome to EstateHub',
      body: 'Save searches to get alerts when new listings match.',
      link: '/search',
      read: chance(0.7),
      createdAt: daysAgo(int(30, 300)),
    });
  }
  await inChunks(notifications, (data) => prisma.notification.createMany({ data }));
  console.log(`  saved searches: ${savedSearches.length}, notifications: ${notifications.length}`);

  console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)}s. Sign in with admin@example.com / ${PASSWORD}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
