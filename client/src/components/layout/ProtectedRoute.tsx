import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { UserRole } from '@shared/types';
import { useAuth } from '@/context/AuthContext';
import { Button, EmptyState, PageLoader } from '@/components/ui';
import { ROLE_LABELS } from '@/utils/labels';
import { ROUTES } from '@/routes';

export interface ProtectedRouteProps {
  /** Allowed roles; any signed-in user when omitted. */
  roles?: UserRole[];
  /** Rendered when allowed; otherwise renders <Outlet />. */
  children?: ReactNode;
}

/**
 * Guards a route. While the session is being restored it shows a loader; signed-out users are
 * sent to /login?redirect=<current path>; signed-in users with the wrong role see a 403 state.
 */
export function ProtectedRoute({ roles, children }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader label="Checking your session…" />;

  if (!user) {
    const redirect = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={ROUTES.login(redirect)} replace state={{ from: redirect }} />;
  }

  if (roles && roles.length > 0 && !roles.includes(user.role)) {
    const allowed = roles.map((r) => ROLE_LABELS[r].toLowerCase()).join(' or ');
    return (
      <div className="page page--md">
        <EmptyState
          icon="alert"
          title="You don't have access to this page"
          description={`This area is only available to ${allowed} accounts. You're signed in as ${user.name}.`}
          action={
            <Button to={ROUTES.dashboard} variant="outline">
              Back to dashboard
            </Button>
          }
        />
      </div>
    );
  }

  return <>{children ?? <Outlet />}</>;
}

/** Inverse guard for /login and /register: signed-in users are bounced to `to`. */
export function GuestRoute({ children, to = ROUTES.home }: { children?: ReactNode; to?: string }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (user) return <Navigate to={to} replace />;
  return <>{children ?? <Outlet />}</>;
}
