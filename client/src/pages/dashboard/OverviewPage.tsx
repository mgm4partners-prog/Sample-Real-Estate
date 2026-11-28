import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { AgentDashboardStats, Appointment, Favorite, SavedSearch, User } from '@shared/types';
import { api } from '@/api';
import { Button, Card, CardBody, CardHeader, EmptyState, Icon, PageLoader } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks';
import { ROUTES } from '@/App';
import { LineChart } from '@/features/charts';
import { AppointmentCard, StatCard, percentChange, upcomingAppointments, useDashboard } from '@/features/dashboard';
import { PropertyCard } from '@/features/properties';
import { deriveFilterChips } from '@/features/search/filterUtils';
import { formatCompactNumber, formatDate, formatNumber } from '@/utils/format';

function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

function firstName(user: User): string {
  return user.name.split(/\s+/)[0] ?? user.name;
}

/** Sum of the last `n` points vs. the `n` before them. */
function periodChange(series: number[], n: number): number | null {
  if (series.length < n * 2) return null;
  const cur = series.slice(-n).reduce((a, b) => a + b, 0);
  const prev = series.slice(-2 * n, -n).reduce((a, b) => a + b, 0);
  return percentChange(cur, prev);
}

function UpcomingAppointments({ appointments, role }: { appointments: Appointment[]; role: User['role'] }) {
  const upcoming = upcomingAppointments(appointments, Date.now(), 4);
  return (
    <Card>
      <CardHeader>
        <div className="card-title-row">
          <h2 className="card-title">Upcoming appointments</h2>
          <Link to={ROUTES.appointments} className="text-sm">View all</Link>
        </div>
      </CardHeader>
      <CardBody>
        {upcoming.length === 0 ? (
          <EmptyState icon="calendar" title="Nothing scheduled" description="Booked viewings will show up here." />
        ) : (
          <div className="stack stack--sm">
            {upcoming.map((a) => (
              <AppointmentCard key={a.id} appointment={a} role={role} compact />
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}

function AgentOverview({ stats, appointments, user }: { stats: AgentDashboardStats; appointments: Appointment[]; user: User }) {
  const views = stats.viewsByDay.map((d) => d.views);
  const weekDelta = periodChange(views, 7);
  const topMax = Math.max(1, ...stats.topListings.map((l) => l.viewCount));

  return (
    <>
      <div className="stat-grid">
        <StatCard label="Active listings" value={formatNumber(stats.activeListings)} icon="home" tone="primary"
          hint={`${stats.pendingListings} pending`} to={ROUTES.listings} />
        <StatCard label="Total views" value={formatCompactNumber(stats.totalViews)} icon="eye" tone="success"
          delta={weekDelta} hint="vs. previous 7 days" trend={views.slice(-14)} />
        <StatCard label="New inquiries" value={formatNumber(stats.newInquiries)} icon="mail" tone="warning" to={ROUTES.inquiries} />
        <StatCard label="Sold this year" value={formatNumber(stats.soldThisYear)} icon="star" tone="danger"
          hint={`${stats.upcomingAppointments} upcoming viewings`} />
      </div>

      <div className="dashboard-grid dashboard-grid--2-1">
        <Card>
          <CardHeader>
            <h2 className="card-title">Listing views</h2>
            <p className="text-sm text-muted">Daily views across all your listings</p>
          </CardHeader>
          <CardBody>
            <LineChart
              data={stats.viewsByDay}
              x={(d) => d.date}
              series={[{ key: 'views', label: 'Views', value: (d) => d.views }]}
              area
              formatAxisLabel={(iso) => formatDate(`${iso}T00:00:00`, { month: 'short', day: 'numeric' })}
              formatTooltipTitle={(iso) => formatDate(`${iso}T00:00:00`, { weekday: 'long', month: 'short', day: 'numeric' })}
              ariaLabel={`Daily listing views over the last ${stats.viewsByDay.length} days`}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader>
            <h2 className="card-title">Top listings</h2>
          </CardHeader>
          <CardBody>
            {stats.topListings.length === 0 ? (
              <EmptyState icon="building" title="No listings yet" action={<Button to={ROUTES.newListing} leftIcon="plus">Create listing</Button>} />
            ) : (
              <ol className="top-listings">
                {stats.topListings.map((l, i) => (
                  <li key={l.id} className="top-listings__item">
                    <span className="top-listings__rank">{i + 1}</span>
                    <div className="top-listings__main">
                      <Link to={ROUTES.property(l.slug)} className="top-listings__title truncate">{l.title}</Link>
                      <div className="top-listings__bar" aria-hidden="true">
                        <span style={{ width: `${(l.viewCount / topMax) * 100}%` }} />
                      </div>
                      <span className="top-listings__meta">
                        <Icon name="eye" size={14} /> {formatNumber(l.viewCount)}
                        <Icon name="heart" size={14} /> {formatNumber(l.favoriteCount)}
                      </span>
                    </div>
                    <Link to={ROUTES.editListing(l.id)} className="top-listings__edit" aria-label={`Edit ${l.title}`}>
                      <Icon name="edit" size={16} />
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </CardBody>
        </Card>
      </div>

      <UpcomingAppointments appointments={appointments} role={user.role} />
    </>
  );
}

function BuyerOverview({
  favorites,
  searches,
  appointments,
  user,
}: {
  favorites: Favorite[];
  searches: SavedSearch[];
  appointments: Appointment[];
  user: User;
}) {
  const { counts } = useDashboard();
  const recentFavorites = favorites
    .filter((f) => f.property)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 3);
  const upcomingCount = upcomingAppointments(appointments).length;

  return (
    <>
      <div className="stat-grid">
        <StatCard label="Favorites" value={formatNumber(favorites.length)} icon="heart" tone="danger" to={ROUTES.favorites} />
        <StatCard label="Saved searches" value={formatNumber(searches.length)} icon="search" tone="primary"
          hint={`${searches.filter((s) => s.alertsEnabled).length} with alerts`} to={ROUTES.savedSearches} />
        <StatCard label="Upcoming viewings" value={formatNumber(upcomingCount)} icon="calendar" tone="success" to={ROUTES.appointments} />
        <StatCard label="Unread messages" value={formatNumber(counts.messages)} icon="chat" tone="warning" to={ROUTES.messages} />
      </div>

      <Card>
        <CardHeader>
          <div className="card-title-row">
            <h2 className="card-title">Recently saved homes</h2>
            <Link to={ROUTES.favorites} className="text-sm">All favorites</Link>
          </div>
        </CardHeader>
        <CardBody>
          {recentFavorites.length === 0 ? (
            <EmptyState
              icon="heart"
              title="No favorites yet"
              description="Tap the heart on any listing to keep track of it here."
              action={<Button to={ROUTES.search()} leftIcon="search">Browse homes</Button>}
            />
          ) : (
            <div className="grid grid--3">
              {recentFavorites.map((f) => (
                <PropertyCard key={f.id} property={f.property!} />
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <div className="dashboard-grid dashboard-grid--2">
        <Card>
          <CardHeader>
            <div className="card-title-row">
              <h2 className="card-title">Saved searches</h2>
              <Link to={ROUTES.savedSearches} className="text-sm">Manage</Link>
            </div>
          </CardHeader>
          <CardBody>
            {searches.length === 0 ? (
              <EmptyState icon="search" title="No saved searches" description="Save a search to get alerts for new matches." />
            ) : (
              <ul className="saved-search-mini">
                {searches.slice(0, 5).map((s) => (
                  <li key={s.id}>
                    <Link to={ROUTES.search(s.params)} className="saved-search-mini__link">
                      <span className="font-medium">{s.name}</span>
                      <span className="text-sm text-muted truncate">
                        {deriveFilterChips(s.params).map((c) => c.label).join(' · ') || 'All homes'}
                      </span>
                    </Link>
                    {s.alertsEnabled && <Icon name="bell" size={16} title="Alerts on" />}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
        <UpcomingAppointments appointments={appointments} role={user.role} />
      </div>
    </>
  );
}

export default function OverviewPage() {
  const { user, hasRole } = useAuth();
  const isSeller = hasRole('agent', 'admin');
  const isAdmin = hasRole('admin');

  const { data, loading, error, reload } = useAsync(
    async (signal) => {
      if (isSeller) {
        const [stats, appointments] = await Promise.all([
          // Admins without an agent profile have no seller stats; show the admin shortcut instead.
          api.agents.dashboard(signal).catch((e: unknown) => {
            if (isAdmin && !(e instanceof Error && e.name === 'AbortError')) return null;
            throw e;
          }),
          api.appointments.list(signal),
        ]);
        return { kind: 'agent' as const, stats, appointments };
      }
      const [favorites, searches, appointments] = await Promise.all([
        api.favorites.list(),
        api.savedSearches.list(),
        api.appointments.list(signal),
      ]);
      return { kind: 'buyer' as const, favorites, searches, appointments };
    },
    [isSeller, isAdmin],
  );

  const subtitle = useMemo(
    () => (isSeller ? 'Here’s how your listings are performing.' : 'Pick up where you left off.'),
    [isSeller],
  );

  if (!user) return <PageLoader />;

  return (
    <PageContainer
      title={`${greeting()}, ${firstName(user)}`}
      documentTitle="Dashboard"
      subtitle={subtitle}
      size="full"
      actions={
        isSeller ? (
          <Button to={ROUTES.newListing} leftIcon="plus">New listing</Button>
        ) : (
          <Button to={ROUTES.search()} leftIcon="search" variant="secondary">Find homes</Button>
        )
      }
    >
      <div className="dashboard-page">
        {loading && !data ? (
          <PageLoader />
        ) : error ? (
          <EmptyState
            icon="alert"
            title="Could not load your dashboard"
            description={error.message}
            action={<Button onClick={() => void reload()}>Try again</Button>}
          />
        ) : data?.kind === 'agent' && data.stats ? (
          <AgentOverview stats={data.stats} appointments={data.appointments} user={user} />
        ) : data?.kind === 'agent' ? (
          <>
            <Card>
              <CardBody>
                <div className="card-title-row">
                  <div>
                    <h2 className="card-title">Administration</h2>
                    <p className="text-sm text-muted">Site-wide statistics, users and agent verification.</p>
                  </div>
                  <Button to={ROUTES.admin} rightIcon="chevron-right">Open admin console</Button>
                </div>
              </CardBody>
            </Card>
            <UpcomingAppointments appointments={data.appointments} role={user.role} />
          </>
        ) : data?.kind === 'buyer' ? (
          <BuyerOverview favorites={data.favorites} searches={data.searches} appointments={data.appointments} user={user} />
        ) : null}
      </div>
    </PageContainer>
  );
}
