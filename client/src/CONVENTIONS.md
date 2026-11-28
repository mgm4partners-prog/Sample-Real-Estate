# EstateHub Client Conventions

This is the binding contract for everyone writing code under `client/src`. The foundation
(API layer, contexts, hooks, UI kit, layout, utils, styles) is described here. Pages import
from it; they do not re-implement it.

Stack: React 18, TypeScript (strict), Vite, react-router-dom v6, plain global CSS
(no CSS modules, no UI libraries).

---

## 1. Imports and aliases

| Alias | Resolves to | Example |
|-------|-------------|---------|
| `@shared` | `../shared/src/index.ts` | `import type { Property } from '@shared';` |
| `@shared/*` | `../shared/src/*` | `import { AMENITIES } from '@shared/api';` |
| `@/*` | `client/src/*` | `import { Button } from '@/components/ui';` |

Rules:

- Use `import type` for shared types.
- Import UI components from the barrel `@/components/ui`, never from individual files.
- Import the API client as `import { api } from '@/api';` and call `api.<resource>.<fn>()`.
- Pages are **default exports**. Everything else uses named exports.

## 2. Routes (`App.tsx`)

All pages are lazy-loaded with `React.lazy`. Every route below renders inside the root layout
(Header + `<main>` + Footer) except where noted.

| Path | Page file (default export) | Guard |
|------|----------------------------|-------|
| `/` | `pages/HomePage` | public |
| `/search` | `pages/SearchPage` | public |
| `/properties/:idOrSlug` | `pages/PropertyDetailPage` | public |
| `/compare` | `pages/ComparePage` | public |
| `/favorites` | `pages/FavoritesPage` | signed in |
| `/mortgage` | `pages/MortgagePage` | public |
| `/agents` | `pages/AgentsPage` | public |
| `/agents/:id` | `pages/AgentProfilePage` | public |
| `/login` | `pages/LoginPage` | public (redirects home if signed in) |
| `/register` | `pages/RegisterPage` | public |
| `/forgot-password` | `pages/ForgotPasswordPage` | public |
| `/reset-password?token=...` | `pages/ResetPasswordPage` | public |
| `/dashboard` | `pages/dashboard/DashboardLayout` (**must render `<Outlet />`**) | signed in |
| `/dashboard` (index) | `pages/dashboard/OverviewPage` | signed in |
| `/dashboard/listings` | `pages/dashboard/ListingsPage` | agent, admin |
| `/dashboard/listings/new` | `pages/dashboard/ListingEditorPage` | agent, admin |
| `/dashboard/listings/:id/edit` | `pages/dashboard/ListingEditorPage` | agent, admin |
| `/dashboard/inquiries` | `pages/dashboard/InquiriesPage` | agent, admin |
| `/dashboard/appointments` | `pages/dashboard/AppointmentsPage` | signed in |
| `/dashboard/messages` | `pages/dashboard/MessagesPage` | signed in |
| `/dashboard/messages/:conversationId` | `pages/dashboard/MessagesPage` | signed in |
| `/dashboard/saved-searches` | `pages/dashboard/SavedSearchesPage` | signed in |
| `/dashboard/settings` | `pages/dashboard/ProfileSettingsPage` | signed in |
| `/dashboard/notifications` | `pages/dashboard/NotificationsPage` | signed in |
| `/admin` | `pages/admin/AdminPage` | admin |
| `*` | `pages/NotFoundPage` | public |

`ListingEditorPage` is used for both "new" and "edit"; check `useParams().id`.
`ROUTES` in `App.tsx` exports path helpers:

```ts
import { ROUTES } from '@/App';
ROUTES.property(p.slug)        // "/properties/<slug>"
ROUTES.agent(id)               // "/agents/<id>"
ROUTES.editListing(id)         // "/dashboard/listings/<id>/edit"
ROUTES.conversation(id)        // "/dashboard/messages/<id>"
ROUTES.search(params?)         // "/search?..." built with serializeSearchParams
ROUTES.login(redirectTo?)      // "/login?redirect=..."
```

Static members: `home, search, compare, favorites, mortgage, agents, login, register,
forgotPassword, resetPassword, dashboard, listings, newListing, inquiries, appointments,
messages, savedSearches, settings, notifications, admin` (the ones that take arguments are
functions; see the source).

## 3. API layer (`src/api`)

### `api/http.ts`

```ts
class ApiError extends Error { status: number; code: string; details?: unknown }
isApiError(e: unknown): e is ApiError
getErrorMessage(e: unknown, fallback?: string): string   // safe text for toasts/forms
getFieldErrors(e: unknown): Record<string, string>       // from error.details when it is a field map

interface RequestOptions {
  query?: Record<string, unknown>;  // serialized with toQueryString (arrays comma-joined)
  body?: unknown;                   // JSON-encoded unless FormData
  headers?: Record<string, string>;
  signal?: AbortSignal;
  auth?: boolean;                   // default true: attach bearer + auto-refresh on 401
}

http.get<T>(path, options?)
http.post<T>(path, body?, options?)
http.put<T>(path, body?, options?)
http.patch<T>(path, body?, options?)
http.delete<T = void>(path, options?)
http.upload<T>(path, formData, options?)
request<T>(method, path, options?)      // lower-level

tokenStorage.get(): AuthTokens | null  / .set(tokens) / .clear()
tokenStorage.getAccessToken() / .getRefreshToken()
onSessionExpired(listener: () => void): () => void   // fired when refresh fails
API_BASE_URL                                         // VITE_API_URL + "/api/v1"
```

Behaviour: paths are relative to `/api/v1` (`http.get('/properties')`). A 401 on an
authenticated request triggers **one** shared refresh (`POST /auth/refresh`); concurrent 401s
wait on the same in-flight refresh, then each original request is retried once. If refresh
fails, tokens are cleared and `onSessionExpired` listeners fire (AuthContext signs the user
out). 204 responses resolve to `undefined`. Network failures throw `ApiError(status 0,
code 'NETWORK_ERROR')`. Aborts rethrow the native `AbortError` (check `e.name === 'AbortError'`).

### Resource modules (`api.<resource>`)

Every function returns a Promise of the type in `shared/src/types.ts`. Functions that list
accept an optional trailing `signal?: AbortSignal`.

| Module | Functions |
|--------|-----------|
| `auth` | `register({name,email,password,role?})→AuthResponse`, `login({email,password})→AuthResponse`, `refresh(refreshToken)→AuthTokens`, `logout(refreshToken)→void`, `me()→User`, `forgotPassword(email)→void`, `resetPassword(token,password)→void` |
| `users` | `updateMe(Partial<User>)→User`, `changePassword({currentPassword,newPassword})→void`, `list({page?,pageSize?,role?,q?})→Paginated<User>`, `update(id, Partial<User>)→User`, `remove(id)→void` |
| `properties` | `search(params: PropertySearchParams, signal?)→Paginated<Property>`, `featured()→Property[]`, `get(idOrSlug)→Property`, `similar(id)→Property[]`, `create(PropertyInput)→Property`, `update(id, Partial<PropertyInput>)→Property`, `remove(id)→void`, `setStatus(id, ListingStatus)→Property`, `mine({page?,pageSize?,status?})→Paginated<Property>` |
| `favorites` | `list()→Favorite[]`, `add(propertyId)→Favorite`, `remove(propertyId)→void` |
| `savedSearches` | `list()→SavedSearch[]`, `create({name,params,alertsEnabled?})→SavedSearch`, `update(id, Partial<{name,params,alertsEnabled}>)→SavedSearch`, `remove(id)→void` |
| `inquiries` | `create({propertyId,name,email,phone?,message})→Inquiry`, `listForAgent({page?,pageSize?,status?})→Paginated<Inquiry>`, `updateStatus(id, InquiryStatus)→Inquiry` |
| `appointments` | `list()→Appointment[]`, `create({propertyId,scheduledAt,notes?})→Appointment`, `update(id,{status?,scheduledAt?})→Appointment`, `availability(agentId, date 'YYYY-MM-DD')→string[]` |
| `messages` | `conversations()→Conversation[]`, `start({recipientId,propertyId?,body})→Conversation`, `list(conversationId,{before?})→Message[]`, `send(conversationId, body)→Message`, `markRead(conversationId)→void` |
| `agents` | `list({city?,q?,page?,pageSize?})→Paginated<AgentProfile>`, `get(id)→AgentProfile`, `listings(id,{page?,pageSize?})→Paginated<Property>`, `reviews(id)→Review[]`, `addReview(id,{rating,comment})→Review`, `upsertProfile(AgentProfileInput)→AgentProfile`, `dashboard()→AgentDashboardStats` |
| `notifications` | `list()→Notification[]`, `markRead(id)→void`, `markAllRead()→void` |
| `mortgage` | `calculate(MortgageInput)→MortgageResult` |
| `admin` | `stats()→AdminStats`, `verifyAgent(id)→AgentProfile` |
| `uploads` | `image(file: File)→{url}` |

`AgentProfileInput` = `{ agencyName, licenseNumber, yearsExperience, specialties, serviceAreas }`
(exported from `api/agents.ts`).

Query encoding for `PropertySearchParams` (also used in page URLs): arrays are comma-joined
(`propertyType=house,condo`), `bounds` is `bounds=north,south,east,west`, empty values omitted.

## 4. Contexts (`src/context`)

Providers are mounted once in `App.tsx` (order: Theme > Toast > Auth > Favorites > Compare).
Each hook throws if used outside its provider.

```ts
useAuth(): {
  user: User | null;
  loading: boolean;                       // true while restoring the session on boot
  isAuthenticated: boolean;
  hasRole(...roles: UserRole[]): boolean;
  login(email, password): Promise<User>;
  register({name,email,password,role?}): Promise<User>;
  logout(): Promise<void>;
  updateUser(patch: Partial<User>): Promise<User>;   // PATCH /users/me then updates state
  setUser(user: User | null): void;                  // local-only update
  refreshUser(): Promise<User | null>;
}

useTheme(): { theme: 'light'|'dark'; preference: 'light'|'dark'|'system';
              setPreference(p): void; toggleTheme(): void }
// Sets <html data-theme="light|dark">. Persisted in localStorage "estatehub.theme".

useToast(): { show({ title?, message, variant?, duration? }): string;
              success(message, title?): string; error(message, title?): string;
              info(message, title?): string; warning(message, title?): string;
              dismiss(id): void }
// variant: 'success' | 'error' | 'info' | 'warning'; duration ms (0 = sticky, default 4500)

useCompare(): { ids: string[]; max: 4; isFull: boolean; has(id): boolean;
                add(id): boolean; remove(id): void; toggle(id): boolean; clear(): void }
// add/toggle return false (and toast a warning) when the list is full.
// Persisted in localStorage "estatehub.compare" (wrapped in try/catch).

useFavorites(): { ids: Set<string>; loading: boolean; isFavorite(id): boolean;
                  toggle(propertyId): Promise<boolean>;  // resolves to new favorited state
                  refresh(): Promise<void> }
// Optimistic. When signed out, toggle() shows a toast, navigates to /login, resolves false.
```

## 5. Hooks (`src/hooks`, barrel `@/hooks`)

```ts
useAsync<T>(fn: (signal: AbortSignal) => Promise<T>, deps: unknown[] = [], opts?: { immediate?: boolean })
  → { data: T | undefined; error: Error | null; loading: boolean;
      reload(): Promise<T | undefined>; setData: Dispatch<SetStateAction<T | undefined>> }
  // Aborts the previous run when deps change or on unmount. immediate defaults to true.

useDebounce<T>(value: T, delayMs = 300): T
useLocalStorage<T>(key, initial: T | (() => T)) → [value, setValue, remove]  // syncs across tabs
useQueryParams() → { params: PropertySearchParams;
                     setParams(patch: Partial<PropertySearchParams>, opts?: { replace?: boolean; resetPage?: boolean }): void;
                     replaceParams(next: PropertySearchParams, opts?: { replace?: boolean }): void;
                     clearParams(): void }
  // patch values of undefined / '' / [] remove the key. resetPage defaults to true
  // (any change other than `page` drops page back to 1).
usePagination({ page, totalPages, siblingCount = 1 }) → Array<number | 'ellipsis'>
getPaginationRange(page, totalPages, siblingCount = 1)   // pure version
useMediaQuery(query: string): boolean
useBreakpoint(): { isMobile: boolean; isTablet: boolean; isDesktop: boolean }
BREAKPOINTS = { sm: 640, md: 768, lg: 1024, xl: 1280 }
useOnClickOutside(ref | ref[], handler: (e) => void, enabled = true)
useIntersectionObserver<T extends Element>({ threshold?, root?, rootMargin?, freezeOnceVisible? })
  → { ref: (node: T | null) => void; entry: IntersectionObserverEntry | null; isIntersecting: boolean }
useDocumentTitle(title?: string)   // "<title> · EstateHub"; restores previous on unmount
useForm<V>({ initialValues, validate?: (v) => Partial<Record<keyof V, string>>, onSubmit })
  → { values, errors, touched, submitting, setValue(name, value), setValues, setErrors,
      handleChange (for input/select/textarea onChange), handleBlur, handleSubmit(e?), reset(),
      fieldProps(name) → { name, value, onChange, onBlur, error } }
```

## 6. UI kit (`@/components/ui`)

All accept `className` and forward native props where sensible. Form controls use
`forwardRef` and accept `label`, `hint`, `error` and generate an id via `useId` if none given.

| Component | Key props |
|-----------|-----------|
| `Button` | `variant: 'primary'(default)\|'secondary'\|'outline'\|'ghost'\|'danger'\|'link'`, `size: 'sm'\|'md'\|'lg'`, `loading`, `fullWidth`, `leftIcon`, `rightIcon` (IconName or node), `to` (renders router `Link`), `href` (renders `<a>`) |
| `IconButton` | `icon: IconName`, `label` (required, aria-label), `variant`, `size`, `badge?: number`, `active?` |
| `Input` | `label`, `hint`, `error`, `leftIcon?: IconName`, `rightElement?`, + input props |
| `TextArea` | `label`, `hint`, `error`, `showCount` (with `maxLength`) |
| `Select` | `label`, `hint`, `error`, `options: {value,label,disabled?}[]`, `placeholder` |
| `Checkbox` | `label`, `description`, + input props |
| `RadioGroup` | `name`, `label?`, `options: {value,label,description?,disabled?}[]`, `value`, `onChange(value)`, `direction: 'row'\|'column'` |
| `RangeSlider` | `min`, `max`, `step`, `value: [number, number]`, `onChange([lo,hi])`, `label?`, `formatValue?` |
| `Modal` | `open`, `onClose`, `title?`, `description?`, `size: 'sm'\|'md'\|'lg'\|'xl'`, `footer?`, `closeOnOverlayClick` (default true) |
| `Drawer` | `open`, `onClose`, `title?`, `side: 'left'\|'right'`, `footer?`, `width?` |
| `Tabs` | `items: {id,label,badge?,disabled?,content?}[]`, `value`, `onChange(id)`, `variant: 'line'\|'pill'` (renders active `content` in a tabpanel when given) |
| `Badge` | `variant: 'neutral'\|'primary'\|'success'\|'warning'\|'danger'\|'info'`, `size: 'sm'\|'md'`, `dot?` |
| `Card`, `CardHeader`, `CardBody`, `CardFooter` | `Card`: `hoverable`, `padded`, `as` |
| `Avatar` | `src?`, `name`, `size: 'xs'\|'sm'\|'md'\|'lg'\|'xl'` (initials fallback) |
| `Spinner` | `size: 'sm'\|'md'\|'lg'`, `label?`; `PageLoader` centered full-area spinner |
| `Skeleton` | `width?`, `height?`, `variant: 'text'\|'rect'\|'circle'`, `lines?` |
| `Pagination` | `page`, `totalPages`, `onChange(page)`, `siblingCount?` (hidden when totalPages <= 1) |
| `Tooltip` | `content`, `placement: 'top'\|'bottom'\|'left'\|'right'`, single element child |
| `Dropdown` | `trigger: (props: {open, toggle}) => ReactNode` or ReactNode, `items: DropdownItem[]`, `align: 'start'\|'end'`, `header?`, `children?` (custom panel) |
| `EmptyState` | `icon?: IconName`, `title`, `description?`, `action?` |
| `ErrorBoundary` | `fallback?: ReactNode \| ((error, reset) => ReactNode)`, `resetKeys?: unknown[]`, `onError?` |
| `Rating` | `value`, `max=5`, `onChange?` (interactive when set), `size`, `showValue`, `count?` |
| `Icon` | `name: IconName`, `size=20`, `title?`, `strokeWidth=2` |

`DropdownItem = { id: string; label: ReactNode; icon?: IconName; onSelect?: () => void;
to?: string; danger?: boolean; divider?: boolean; disabled?: boolean }`.

`IconName`: `bed, bath, area, heart, heart-filled, search, map, map-pin, phone, mail,
calendar, chat, bell, user, close, chevron-down, chevron-up, chevron-left, chevron-right,
menu, star, star-filled, check, plus, minus, trash, edit, upload, home, building, filter,
sun, moon, logout, settings, eye, compare, car, external, info, alert` (exported as
`ICON_NAMES`).

## 7. Layout (`@/components/layout`)

- `Header`, `Footer` — mounted by the root layout; pages never render them.
- `PageContainer` — `title?`, `subtitle?`, `actions?`, `breadcrumbs?: {label,to?}[]`,
  `size: 'sm'|'md'|'lg'|'full'` (default `'lg'`), `documentTitle?` (defaults to `title`
  when it is a string). Wrap every top-level page in it (dashboard pages too).
- `ProtectedRoute` — `roles?: UserRole[]`, `children?` (renders `<Outlet />` without
  children). Signed-out users go to `/login?redirect=<current path>`; wrong role shows a
  403 empty state.

## 8. Utils (`@/utils`)

```ts
// format.ts
formatCurrency(value, { compact?, maximumFractionDigits?, currency='USD' })
formatPrice(price, listingType?)          // "$2,500/mo" for rent, "$1.25M" style with { compact: true }
formatNumber(n), formatCompactNumber(n)   // "1,234", "1.2K"
formatSqft(n)                             // "1,850 sqft"
formatPercent(n, digits=1)                // takes a percentage number: 6.5 -> "6.5%"
formatDate(iso, opts?), formatDateTime(iso), formatTime(iso)
formatRelativeTime(iso, now = Date.now()) // "just now", "5 minutes ago", "in 2 days"
formatAddress(address, { short? })        // "123 Elm St, Springfield, IL 62701" / "Springfield, IL"
pluralize(count, singular, plural?)       // "3 beds"
truncate(text, max), initials(name)

// labels.ts
PROPERTY_TYPE_LABELS, LISTING_TYPE_LABELS, LISTING_STATUS_LABELS, SORT_LABELS,
INQUIRY_STATUS_LABELS, APPOINTMENT_STATUS_LABELS, ROLE_LABELS, STATUS_BADGE_VARIANT
// plus option arrays ready for <Select>: SORT_OPTIONS, PROPERTY_TYPE_OPTIONS, LISTING_TYPE_OPTIONS

// validation.ts
isEmail, isPhone, isZip, isUrl, passwordStrength(pw) -> { score: 0..4, label, checks }
validators: required, minLength(n), maxLength(n), email, phone, min(n), max(n), matches(field, label)
validate(values, schema: Record<field, Validator[]>) -> Record<field, string>  (only failing fields)
type Validator = (value, values) => string | undefined

// classNames.ts
cn(...args) / classNames(...args)   // strings, falsy, arrays, { cls: bool } objects

// queryString.ts
toQueryString(obj): string               // generic; no leading "?"
serializeSearchParams(p: PropertySearchParams): string
parseSearchParams(search: string | URLSearchParams): PropertySearchParams
DEFAULT_PAGE_SIZE = 12
```

## 8a. Storage keys

`estatehub.auth` (tokens), `estatehub.theme`, `estatehub.compare`. Never touch these directly;
use the contexts. Your own keys: prefix with `estatehub.`.

## 9. Styling

- Global CSS only. Files: `styles/tokens.css` (design tokens), `base.css` (reset, typography),
  `components.css` (UI kit + layout), `utilities.css` (helpers). Imported once in `main.tsx`.
- Page / feature CSS: create `src/styles/pages/<feature>.css` (or next to your page) and
  `import './<feature>.css'` from the page module. Prefix all classes with the feature name
  (`.search-filters__row`, `.listing-editor__gallery`). BEM-ish: `block__element--modifier`.
- Always use tokens, never raw colors: `var(--color-primary)`, `var(--space-4)`,
  `var(--radius-md)`, `var(--shadow-md)`. Both themes work automatically.
- Mobile first: base styles for phones, then `@media (min-width: 640px | 768px | 1024px | 1280px)`.

### Tokens

Colors: `--color-bg`, `--color-surface`, `--color-surface-2`, `--color-surface-hover`,
`--color-border`, `--color-border-strong`, `--color-text`, `--color-text-muted`,
`--color-text-subtle`, `--color-primary`, `--color-primary-hover`, `--color-primary-soft`,
`--color-primary-contrast`, `--color-accent`, `--color-success|warning|danger|info` and each
with `-soft`, `--color-overlay`, `--color-focus`.
Spacing: `--space-0` … `--space-16` (`--space-1` = 0.25rem, `--space-4` = 1rem).
Radius: `--radius-sm|md|lg|xl|full`. Shadows: `--shadow-sm|md|lg|xl`.
Type: `--font-sans`, `--font-mono`, `--text-xs|sm|base|lg|xl|2xl|3xl|4xl`, `--leading-tight|normal`.
Layout: `--container-max` (1200px), `--header-height` (64px). Motion: `--transition-fast`,
`--transition`. Z: `--z-dropdown`, `--z-sticky`, `--z-drawer`, `--z-modal`, `--z-toast`, `--z-tooltip`.

### Utility classes

Layout: `.container`, `.section`, `.stack` (`--sm`, `--lg`), `.cluster` (`--between`,
`--end`, `--nowrap`), `.grid` + `.grid--2|3|4` (responsive) / `.grid--auto` (auto-fill cards),
`.flex`, `.flex-col`, `.flex-1`, `.items-center`, `.justify-between`, `.gap-1|2|3|4|6|8`,
`.w-full`.
Spacing: `.mt-0|1|2|3|4|6|8`, `.mb-0|1|2|3|4|6|8`, `.p-0|2|4|6`.
Text: `.text-xs|sm|lg|xl|2xl`, `.text-muted`, `.text-subtle`, `.text-center`, `.text-right`,
`.text-danger`, `.text-success`, `.font-medium|semibold|bold`, `.truncate`, `.line-clamp-2|3`,
`.nowrap`.
Visibility: `.sr-only`, `.hide-mobile` (hidden < 768px), `.show-mobile` (hidden >= 768px).
Surfaces: `.surface` (card-like box), `.divider`.

### Component classes (for reuse in custom markup)

`.btn .btn--primary|secondary|outline|ghost|danger|link .btn--sm|lg .btn--block`,
`.icon-btn`, `.field .field__label .field__hint .field__error`, `.input`, `.textarea`,
`.select`, `.badge .badge--<variant>`, `.card .card__header .card__body .card__footer`,
`.avatar`, `.spinner`, `.skeleton`, `.empty-state`, `.page .page__header .page__title
.page__subtitle .page__actions`, `.table` (+ `.table-wrap` for horizontal scroll),
`.chip` / `.chip--active` (toggleable filter pill), `.stat` `.stat__label` `.stat__value`.

## 10. Patterns

- Data loading: `const { data, loading, error, reload } = useAsync((signal) => api.agents.get(id!), [id]);`
  Render `<PageLoader />` while loading, `<EmptyState icon="alert" title="..." action={...}/>` on error.
- Mutations: `try { await api.x.y(); toast.success('Saved'); } catch (e) { toast.error(getErrorMessage(e)); }`
- Use `<Link>` / `ROUTES` for navigation, never `window.location`.
- Never store tokens yourself; never call `fetch` directly — use `api` / `http`.
- Accessibility: every icon-only control uses `IconButton` (has `label`); every input has a label.
