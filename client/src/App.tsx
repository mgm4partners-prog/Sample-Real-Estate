import { lazy, Suspense, type ComponentType, type ElementType, type LazyExoticComponent, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { AuthProvider } from '@/context/AuthContext';
import { FavoritesProvider } from '@/context/FavoritesContext';
import { CompareProvider } from '@/context/CompareContext';
import { ErrorBoundary, PageLoader } from '@/components/ui';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { RootLayout } from '@/components/layout/RootLayout';

export { ROUTES, safeRedirect } from '@/routes';

/* -------------------------------------------------------------------------- */
/* Lazy pages                                                                  */
/* -------------------------------------------------------------------------- */

const RELOAD_FLAG = 'estatehub.chunk-reload';

/**
 * React.lazy with one automatic page reload when a chunk fails to load (typically after a new
 * deploy invalidated old hashed filenames). The flag prevents reload loops.
 */
function lazyPage<T extends ComponentType<object>>(factory: () => Promise<{ default: T }>): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      const mod = await factory();
      try {
        window.sessionStorage.removeItem(RELOAD_FLAG);
      } catch {
        /* ignore */
      }
      return mod;
    } catch (error) {
      let alreadyReloaded = true;
      try {
        alreadyReloaded = window.sessionStorage.getItem(RELOAD_FLAG) === '1';
        if (!alreadyReloaded) window.sessionStorage.setItem(RELOAD_FLAG, '1');
      } catch {
        /* storage unavailable: don't risk a loop */
      }
      if (!alreadyReloaded) {
        window.location.reload();
        // Never resolves; the page is reloading.
        return new Promise<{ default: T }>(() => undefined);
      }
      throw error;
    }
  });
}

const HomePage = lazyPage(() => import('@/pages/HomePage'));
const SearchPage = lazyPage(() => import('@/pages/SearchPage'));
const PropertyDetailPage = lazyPage(() => import('@/pages/PropertyDetailPage'));
const ComparePage = lazyPage(() => import('@/pages/ComparePage'));
const FavoritesPage = lazyPage(() => import('@/pages/FavoritesPage'));
const MortgagePage = lazyPage(() => import('@/pages/MortgagePage'));
const AgentsPage = lazyPage(() => import('@/pages/AgentsPage'));
const AgentProfilePage = lazyPage(() => import('@/pages/AgentProfilePage'));
const LoginPage = lazyPage(() => import('@/pages/LoginPage'));
const RegisterPage = lazyPage(() => import('@/pages/RegisterPage'));
const ForgotPasswordPage = lazyPage(() => import('@/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazyPage(() => import('@/pages/ResetPasswordPage'));
const NotFoundPage = lazyPage(() => import('@/pages/NotFoundPage'));

const DashboardLayout = lazyPage(() => import('@/pages/dashboard/DashboardLayout'));
const OverviewPage = lazyPage(() => import('@/pages/dashboard/OverviewPage'));
const ListingsPage = lazyPage(() => import('@/pages/dashboard/ListingsPage'));
const ListingEditorPage = lazyPage(() => import('@/pages/dashboard/ListingEditorPage'));
const InquiriesPage = lazyPage(() => import('@/pages/dashboard/InquiriesPage'));
const AppointmentsPage = lazyPage(() => import('@/pages/dashboard/AppointmentsPage'));
const MessagesPage = lazyPage(() => import('@/pages/dashboard/MessagesPage'));
const SavedSearchesPage = lazyPage(() => import('@/pages/dashboard/SavedSearchesPage'));
const ProfileSettingsPage = lazyPage(() => import('@/pages/dashboard/ProfileSettingsPage'));
const NotificationsPage = lazyPage(() => import('@/pages/dashboard/NotificationsPage'));

const AdminPage = lazyPage(() => import('@/pages/admin/AdminPage'));

/**
 * Each route gets its own Suspense boundary so a lazy child of a layout (e.g. a dashboard
 * section) only replaces its own area with a loader, keeping the surrounding layout visible.
 */
function page(Component: ElementType, key?: string): ReactNode {
  return (
    <Suspense fallback={<PageLoader />}>
      <Component key={key} />
    </Suspense>
  );
}

const AGENT_ROLES = ['agent', 'admin'] as const;

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<RootLayout />}>
        <Route index element={page(HomePage)} />
        <Route path="search" element={page(SearchPage)} />
        <Route path="properties/:idOrSlug" element={page(PropertyDetailPage)} />
        <Route path="compare" element={page(ComparePage)} />
        <Route path="mortgage" element={page(MortgagePage)} />
        <Route path="agents" element={page(AgentsPage)} />
        <Route path="agents/:id" element={page(AgentProfilePage)} />

        <Route path="login" element={page(LoginPage)} />
        <Route path="register" element={page(RegisterPage)} />
        <Route path="forgot-password" element={page(ForgotPasswordPage)} />
        <Route path="reset-password" element={page(ResetPasswordPage)} />

        <Route element={<ProtectedRoute />}>
          <Route path="favorites" element={page(FavoritesPage)} />
        </Route>

        <Route path="dashboard" element={<ProtectedRoute>{page(DashboardLayout)}</ProtectedRoute>}>
          <Route index element={page(OverviewPage)} />
          <Route element={<ProtectedRoute roles={[...AGENT_ROLES]} />}>
            <Route path="listings" element={page(ListingsPage)} />
            {/* Distinct keys so switching new <-> edit remounts the editor with fresh state. */}
            <Route path="listings/new" element={page(ListingEditorPage, 'new')} />
            <Route path="listings/:id/edit" element={page(ListingEditorPage, 'edit')} />
            <Route path="inquiries" element={page(InquiriesPage)} />
          </Route>
          <Route path="appointments" element={page(AppointmentsPage)} />
          <Route path="messages" element={page(MessagesPage)} />
          <Route path="messages/:conversationId" element={page(MessagesPage)} />
          <Route path="saved-searches" element={page(SavedSearchesPage)} />
          <Route path="settings" element={page(ProfileSettingsPage)} />
          <Route path="notifications" element={page(NotificationsPage)} />
        </Route>

        <Route path="admin" element={<ProtectedRoute roles={['admin']}>{page(AdminPage)}</ProtectedRoute>} />

        <Route path="*" element={page(NotFoundPage)} />
      </Route>
    </Routes>
  );
}

/** Context providers in the documented order: Theme > Toast > Auth > Favorites > Compare. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <FavoritesProvider>
            <CompareProvider>{children}</CompareProvider>
          </FavoritesProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      {/* Inside the router: the default fallback renders a <Link> home. */}
      <ErrorBoundary>
        <AppProviders>
          <AppRoutes />
        </AppProviders>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
