import { useLocation, useNavigate } from 'react-router-dom';
import { Button, EmptyState } from '@/components/ui';
import { PageContainer } from '@/components/layout/PageContainer';
import { ROUTES } from '@/routes';

export default function NotFoundPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const canGoBack = typeof window !== 'undefined' && window.history.length > 1;

  return (
    <PageContainer size="md" documentTitle="Page not found">
      <EmptyState
        icon="map"
        title="We couldn't find that page"
        description={
          <>
            Nothing lives at <code className="not-found__path">{location.pathname}</code>. It may have moved, or the
            listing may no longer be available.
          </>
        }
        action={
          <div className="cluster" style={{ justifyContent: 'center' }}>
            <Button to={ROUTES.search()} leftIcon="search">
              Search homes
            </Button>
            {canGoBack ? (
              <Button variant="outline" onClick={() => navigate(-1)}>
                Go back
              </Button>
            ) : (
              <Button variant="outline" to={ROUTES.home}>
                Home
              </Button>
            )}
          </div>
        }
      />
    </PageContainer>
  );
}
