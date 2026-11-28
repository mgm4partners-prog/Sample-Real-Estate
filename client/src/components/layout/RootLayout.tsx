import { Suspense, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ErrorBoundary, PageLoader } from '@/components/ui';
import { Header } from './Header';
import { Footer } from './Footer';

/**
 * Header + <main> + Footer around every route. Scrolls to top on path changes (not on
 * query-only changes such as filters/pagination handled by the page) and moves focus to
 * <main> so screen-reader users land on the new content.
 */
export function RootLayout() {
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    if (!location.hash) window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname, location.hash]);

  return (
    <div className="app-shell">
      <Header />
      <main id="main-content" ref={mainRef} tabIndex={-1} className="app-main">
        <ErrorBoundary resetKeys={[location.pathname]}>
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}
