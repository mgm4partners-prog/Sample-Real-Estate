// Shared domain types — the API contract between server and client.
// Server responses and client requests MUST conform to these shapes.

export type ID = string;
export type ISODate = string;

export type UserRole = 'buyer' | 'agent' | 'admin';

export interface User {
  id: ID;
  email: string;
  name: string;
  role: UserRole;
  phone?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface AgentProfile {
  id: ID;
  userId: ID;
  user: Pick<User, 'id' | 'name' | 'email' | 'avatarUrl' | 'phone'>;
  agencyName: string;
  licenseNumber: string;
  yearsExperience: number;
  specialties: string[];
  serviceAreas: string[];
  rating: number;
  reviewCount: number;
  listingCount: number;
  verified: boolean;
}

export type PropertyType = 'house' | 'apartment' | 'condo' | 'townhouse' | 'land' | 'commercial';
export type ListingType = 'sale' | 'rent';
export type ListingStatus = 'draft' | 'active' | 'pending' | 'sold' | 'rented' | 'archived';

export interface Address {
  street: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  lat: number;
  lng: number;
}

export interface PropertyImage {
  id: ID;
  url: string;
  caption?: string | null;
  order: number;
}

export interface Property {
  id: ID;
  slug: string;
  title: string;
  description: string;
  propertyType: PropertyType;
  listingType: ListingType;
  status: ListingStatus;
  price: number; // USD; monthly when listingType === 'rent'
  bedrooms: number;
  bathrooms: number;
  areaSqft: number;
  lotSizeSqft?: number | null;
  yearBuilt?: number | null;
  parkingSpaces: number;
  amenities: string[];
  address: Address;
  images: PropertyImage[];
  agentId: ID;
  agent?: AgentProfile;
  featured: boolean;
  viewCount: number;
  favoriteCount: number;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export type PropertyInput = Omit<
  Property,
  'id' | 'slug' | 'agent' | 'agentId' | 'viewCount' | 'favoriteCount' | 'createdAt' | 'updatedAt' | 'images'
> & { images: Array<Omit<PropertyImage, 'id'>> };

export type SortOption = 'newest' | 'price_asc' | 'price_desc' | 'area_desc' | 'popular';

export interface PropertySearchParams {
  q?: string;
  city?: string;
  state?: string;
  propertyType?: PropertyType[];
  listingType?: ListingType;
  minPrice?: number;
  maxPrice?: number;
  minBeds?: number;
  minBaths?: number;
  minArea?: number;
  maxArea?: number;
  amenities?: string[];
  bounds?: { north: number; south: number; east: number; west: number };
  sort?: SortOption;
  page?: number;
  pageSize?: number;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Favorite {
  id: ID;
  userId: ID;
  propertyId: ID;
  property?: Property;
  createdAt: ISODate;
}

export interface SavedSearch {
  id: ID;
  userId: ID;
  name: string;
  params: PropertySearchParams;
  alertsEnabled: boolean;
  createdAt: ISODate;
}

export type InquiryStatus = 'new' | 'contacted' | 'closed';

export interface Inquiry {
  id: ID;
  propertyId: ID;
  property?: Pick<Property, 'id' | 'title' | 'slug' | 'price' | 'images'>;
  userId?: ID | null;
  name: string;
  email: string;
  phone?: string | null;
  message: string;
  status: InquiryStatus;
  createdAt: ISODate;
}

export type AppointmentStatus = 'requested' | 'confirmed' | 'cancelled' | 'completed';

export interface Appointment {
  id: ID;
  propertyId: ID;
  property?: Pick<Property, 'id' | 'title' | 'slug' | 'address'>;
  buyerId: ID;
  buyer?: Pick<User, 'id' | 'name' | 'email'>;
  agentId: ID;
  scheduledAt: ISODate;
  durationMinutes: number;
  status: AppointmentStatus;
  notes?: string | null;
  createdAt: ISODate;
}

export interface Conversation {
  id: ID;
  participants: Array<Pick<User, 'id' | 'name' | 'avatarUrl'>>;
  propertyId?: ID | null;
  lastMessage?: Message | null;
  unreadCount: number;
  updatedAt: ISODate;
}

export interface Message {
  id: ID;
  conversationId: ID;
  senderId: ID;
  body: string;
  readAt?: ISODate | null;
  createdAt: ISODate;
}

export interface Review {
  id: ID;
  agentId: ID;
  authorId: ID;
  author?: Pick<User, 'id' | 'name' | 'avatarUrl'>;
  rating: number; // 1-5
  comment: string;
  createdAt: ISODate;
}

export type NotificationType = 'inquiry' | 'appointment' | 'message' | 'price_drop' | 'saved_search' | 'system';

export interface Notification {
  id: ID;
  userId: ID;
  type: NotificationType;
  title: string;
  body: string;
  link?: string | null;
  read: boolean;
  createdAt: ISODate;
}

export interface MortgageInput {
  homePrice: number;
  downPayment: number;
  interestRate: number; // annual %, e.g. 6.5
  termYears: number;
  propertyTaxRate?: number; // annual %
  insuranceYearly?: number;
  hoaMonthly?: number;
}

export interface AmortizationRow {
  month: number;
  payment: number;
  principal: number;
  interest: number;
  balance: number;
}

export interface MortgageResult {
  loanAmount: number;
  monthlyPrincipalAndInterest: number;
  monthlyTax: number;
  monthlyInsurance: number;
  monthlyHoa: number;
  monthlyTotal: number;
  totalInterest: number;
  totalPaid: number;
  schedule: AmortizationRow[];
}

export interface AgentDashboardStats {
  activeListings: number;
  pendingListings: number;
  soldThisYear: number;
  totalViews: number;
  newInquiries: number;
  upcomingAppointments: number;
  viewsByDay: Array<{ date: string; views: number }>;
  topListings: Array<Pick<Property, 'id' | 'title' | 'slug' | 'viewCount' | 'favoriteCount'>>;
}

export interface AdminStats {
  users: number;
  agents: number;
  listings: number;
  activeListings: number;
  inquiries: number;
  listingsByType: Record<PropertyType, number>;
  signupsByMonth: Array<{ month: string; count: number }>;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthResponse {
  user: User;
  tokens: AuthTokens;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
