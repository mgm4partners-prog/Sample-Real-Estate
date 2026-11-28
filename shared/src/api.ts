// REST API contract. Base path: /api/v1. All bodies are JSON.
// Auth: `Authorization: Bearer <accessToken>`. Errors use the ApiError shape.

export const API_PREFIX = '/api/v1';

export const ENDPOINTS = {
  auth: {
    register: 'POST /auth/register', // { name, email, password, role? } -> AuthResponse
    login: 'POST /auth/login', // { email, password } -> AuthResponse
    refresh: 'POST /auth/refresh', // { refreshToken } -> AuthTokens
    logout: 'POST /auth/logout', // { refreshToken } -> 204
    me: 'GET /auth/me', // -> User
    forgotPassword: 'POST /auth/forgot-password', // { email } -> 204
    resetPassword: 'POST /auth/reset-password', // { token, password } -> 204
  },
  users: {
    updateMe: 'PATCH /users/me', // Partial<User> -> User
    changePassword: 'POST /users/me/password', // { currentPassword, newPassword } -> 204
    list: 'GET /users', // admin; ?page&pageSize&role&q -> Paginated<User>
    update: 'PATCH /users/:id', // admin
    remove: 'DELETE /users/:id', // admin
  },
  properties: {
    search: 'GET /properties', // PropertySearchParams as query -> Paginated<Property>
    featured: 'GET /properties/featured', // -> Property[]
    get: 'GET /properties/:idOrSlug', // -> Property (increments viewCount)
    similar: 'GET /properties/:id/similar', // -> Property[]
    create: 'POST /properties', // agent; PropertyInput -> Property
    update: 'PATCH /properties/:id', // owner agent/admin
    remove: 'DELETE /properties/:id',
    setStatus: 'POST /properties/:id/status', // { status } -> Property
    mine: 'GET /properties/mine', // agent -> Paginated<Property>
  },
  favorites: {
    list: 'GET /favorites', // -> Favorite[]
    add: 'POST /favorites', // { propertyId } -> Favorite
    remove: 'DELETE /favorites/:propertyId',
  },
  savedSearches: {
    list: 'GET /saved-searches',
    create: 'POST /saved-searches',
    update: 'PATCH /saved-searches/:id',
    remove: 'DELETE /saved-searches/:id',
  },
  inquiries: {
    create: 'POST /inquiries', // public; { propertyId, name, email, phone?, message }
    listForAgent: 'GET /inquiries', // agent -> Paginated<Inquiry>
    updateStatus: 'PATCH /inquiries/:id', // { status }
  },
  appointments: {
    list: 'GET /appointments', // buyer or agent -> Appointment[]
    create: 'POST /appointments', // { propertyId, scheduledAt, notes? }
    update: 'PATCH /appointments/:id', // { status?, scheduledAt? }
    availability: 'GET /appointments/availability/:agentId', // ?date=YYYY-MM-DD -> string[] slots
  },
  messages: {
    conversations: 'GET /conversations',
    start: 'POST /conversations', // { recipientId, propertyId?, body } -> Conversation
    messages: 'GET /conversations/:id/messages', // ?before -> Message[]
    send: 'POST /conversations/:id/messages', // { body } -> Message
    markRead: 'POST /conversations/:id/read',
  },
  agents: {
    list: 'GET /agents', // ?city&q&page -> Paginated<AgentProfile>
    get: 'GET /agents/:id', // -> AgentProfile
    listings: 'GET /agents/:id/listings',
    reviews: 'GET /agents/:id/reviews', // -> Review[]
    addReview: 'POST /agents/:id/reviews', // { rating, comment }
    upsertProfile: 'PUT /agents/me', // agent
    dashboard: 'GET /agents/me/dashboard', // -> AgentDashboardStats
  },
  notifications: {
    list: 'GET /notifications',
    markRead: 'POST /notifications/:id/read',
    markAllRead: 'POST /notifications/read-all',
  },
  mortgage: {
    calculate: 'POST /mortgage/calculate', // MortgageInput -> MortgageResult
  },
  admin: {
    stats: 'GET /admin/stats', // -> AdminStats
    verifyAgent: 'POST /admin/agents/:id/verify',
  },
  uploads: {
    image: 'POST /uploads/image', // multipart "file" -> { url }
  },
} as const;

export const AMENITIES = [
  'Pool', 'Gym', 'Garage', 'Garden', 'Balcony', 'Fireplace', 'Air Conditioning',
  'Central Heating', 'Washer/Dryer', 'Dishwasher', 'Hardwood Floors', 'Walk-in Closet',
  'Pet Friendly', 'Doorman', 'Elevator', 'Security System', 'Solar Panels', 'EV Charging',
  'Patio', 'Basement', 'Waterfront', 'Mountain View', 'Furnished', 'Storage',
] as const;

export const PROPERTY_TYPES = ['house', 'apartment', 'condo', 'townhouse', 'land', 'commercial'] as const;
export const LISTING_STATUSES = ['draft', 'active', 'pending', 'sold', 'rented', 'archived'] as const;
