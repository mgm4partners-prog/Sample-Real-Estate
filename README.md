# EstateHub

A full-stack real estate listing and brokerage platform. Buyers search and save listings, book tours and message agents; agents manage listings, inquiries and appointments; admins moderate users and verify agents.

## Stack

| Layer   | Tech |
|---------|------|
| Client  | React 18, TypeScript, Vite, React Router 6, plain CSS (light/dark themes), dependency-free SVG charts and maps |
| Server  | Node 18, Express 4, TypeScript, Prisma (PostgreSQL), Zod, JWT access + rotating refresh tokens |
| Shared  | `@estatehub/shared` — domain types, REST contract, mortgage math |
| Tests   | Vitest, Testing Library, Supertest |

## Layout

```
shared/   domain types, API contract, shared utilities
server/   Express API (src/modules/* per resource), Prisma schema and seed
client/   React SPA (pages/, features/, components/ui, api/, context/, hooks/)
```

## Features

- Listing search with text, price, beds/baths, area, amenities, map bounds and sort, synced to the URL
- Property detail with gallery lightbox, map, mortgage estimate, inquiry form and tour scheduling
- Favorites, side-by-side comparison (up to 4), saved searches with alerts
- Agent directory, profiles and reviews
- Agent dashboard: stats and charts, a multi-step listing editor with photo upload, inquiries, an appointment calendar and messaging
- Admin console: platform stats, user management, agent verification
- Notifications for inquiries, appointments, messages and saved-search matches

## Getting started

```bash
npm install
cp server/.env.example server/.env    # set DATABASE_URL and JWT secrets
npm run prisma:migrate --workspace server
npm run seed --workspace server
npm run dev
```

The API runs on `http://localhost:4000/api/v1`, and the client runs on `http://localhost:5173`.

## Testing

```bash
npm test
```

## License

MIT
