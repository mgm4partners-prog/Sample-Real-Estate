# Server conventions

Contract: `@estatehub/shared` (`shared/src/types.ts`, `shared/src/api.ts`). All routes live under `/api/v1`.

## Module layout

Each resource lives in `src/modules/<name>/` with `<name>.routes.ts` (default-exports an `express.Router`),
`<name>.controller.ts`, `<name>.service.ts`, `<name>.schemas.ts`. `src/routes.ts` mounts every router:

| Router file                                   | Mount path        |
|-----------------------------------------------|-------------------|
| `modules/auth/auth.routes`                    | `/auth`           |
| `modules/users/users.routes`                  | `/users`          |
| `modules/uploads/uploads.routes`              | `/uploads`        |
| `modules/properties/properties.routes`        | `/properties`     |
| `modules/favorites/favorites.routes`          | `/favorites`      |
| `modules/savedSearches/savedSearches.routes`  | `/saved-searches` |
| `modules/inquiries/inquiries.routes`          | `/inquiries`      |
| `modules/appointments/appointments.routes`    | `/appointments`   |
| `modules/messages/messages.routes`            | `/conversations`  |
| `modules/agents/agents.routes`                | `/agents`         |
| `modules/notifications/notifications.routes`  | `/notifications`  |
| `modules/mortgage/mortgage.routes`            | `/mortgage`       |
| `modules/admin/admin.routes`                  | `/admin`          |

## `src/lib` (import from `../../lib`)

| Export | Description |
|--------|-------------|
| `prisma` | Shared `PrismaClient` singleton. |
| `logger` | pino logger. Use `logger.child({ module: 'x' })`. |
| `HttpError` | `new HttpError(status, code, message, details?)`. Static helpers: `HttpError.badRequest(msg, details?)`, `.unauthorized(msg?)`, `.forbidden(msg?)`, `.notFound(msg?)`, `.conflict(msg, details?)`, `.tooMany(msg?)`. Throw it anywhere; the error handler renders `ApiError`. |
| `asyncHandler(fn)` | Wraps an async `(req, res, next)` handler and forwards rejections to `next`. |
| `paginate(page, pageSize)` | Returns `{ skip, take }` (page is 1-based; pageSize clamped to 1..100). |
| `buildPaginated(items, total, page, pageSize)` | Returns `Paginated<T>` (`{ items, page, pageSize, total, totalPages }`). |
| `slugify(text)` | URL slug (`"Sunny 3BR Loft!"` -> `"sunny-3br-loft"`). `uniqueSlug(base, exists)` appends `-2`, `-3`, ... |
| `toUserDto(user)` | Strips `passwordHash`, converts dates to ISO; returns shared `User`. |
| `toIso(date)` | `Date -> ISODate` (null-safe). |
| `mailer` | `{ send({ to, subject, text, html? }) }`; console implementation in dev. |
| `env` | Validated config (also exported from `src/config`). |

## `src/middleware` (import from `../../middleware`)

| Export | Description |
|--------|-------------|
| `authenticate` | Requires `Authorization: Bearer <accessToken>`; sets `req.user = { id, role }` or responds 401. |
| `optionalAuth` | Sets `req.user` when a valid token is present; never rejects. |
| `requireRole(...roles)` | Use after `authenticate`. 403 unless `req.user.role` is in `roles`. |
| `validate({ body?, query?, params? })` | Zod schemas. On success `req.body/query/params` are **replaced with parsed (coerced) values**. On failure: 400 `VALIDATION_ERROR` with `details: [{ path, message }]`. Use `z.coerce.number()` for numeric query params. |

`req.user?: { id: string; role: UserRole }` is declared in `src/types/express.d.ts`.

## Error shape

`{ "error": { "code": "NOT_FOUND", "message": "Property not found", "details"?: ... } }`.
Codes: `BAD_REQUEST`, `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`,
`TOO_MANY_REQUESTS`, `INTERNAL_ERROR`. Prisma `P2002` -> 409 `CONFLICT`, `P2025` -> 404 `NOT_FOUND` automatically.

## Data model notes (`prisma/schema.prisma`)

- Prisma enum values are lowercase and identical to the shared string unions (`'buyer'`, `'active'`, `'price_drop'`...), so they can be returned as-is.
- `Property` stores the address flat (`street, city, state, zip, country, lat, lng`); map to `address: Address` in responses. `amenities` is `String[]`. `price` is `Int` (whole USD), `bathrooms` is `Float`.
- `Property.agentId`, `Appointment.agentId` and `Review.agentId` reference **`AgentProfile.id`** (not `User.id`).
  Resolve the current agent's profile with `prisma.agentProfile.findUnique({ where: { userId: req.user.id } })`.
  Every user registered with role `agent` gets an `AgentProfile` automatically.
- `AgentProfile.rating` / `reviewCount` are denormalized; update them when reviews change. `listingCount` is not stored — compute with `_count`.
- `Property.viewCount` / `favoriteCount` are denormalized counters; `PropertyView` rows (one per view, `viewedAt`) back `viewsByDay`.
- `ConversationParticipant.lastReadAt` drives `unreadCount`; `Message.readAt` is set when the recipient marks the conversation read.
- `SavedSearch.params` is `Json` holding `PropertySearchParams`.
