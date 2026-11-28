import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import type { Review } from '@shared';
import { api } from '@/api';
import { getErrorMessage, isApiError } from '@/api/http';
import { Avatar, Badge, Button, EmptyState, Icon, PageLoader, Pagination, Rating, Tabs } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { ROUTES } from '@/App';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks';
import { AgentContactCard, ReviewForm, ReviewList, summarizeReviews } from '@/features/agents';
import { PropertyGrid } from '@/features/properties';
import { CompareTray } from '@/features/properties/CompareTray';
import { formatNumber } from '@/utils/format';
import '@/styles/features.css';

type TabId = 'listings' | 'reviews' | 'about';
const TAB_IDS: TabId[] = ['listings', 'reviews', 'about'];
const LISTINGS_PAGE_SIZE = 6;

function AgentListings({ agentId }: { agentId: string }) {
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(
    (signal) => api.agents.listings(agentId, { page, pageSize: LISTINGS_PAGE_SIZE }, signal),
    [agentId, page],
  );

  if (error) {
    return (
      <EmptyState
        icon="alert"
        title="Could not load listings"
        description={getErrorMessage(error)}
        action={
          <Button variant="outline" onClick={() => void reload()}>
            Try again
          </Button>
        }
      />
    );
  }

  return (
    <div className="agent-profile__listings">
      {data && data.total > 0 && (
        <p className="text-sm text-muted mb-3">
          {formatNumber(data.total)} active {data.total === 1 ? 'listing' : 'listings'}
        </p>
      )}
      <PropertyGrid
        properties={data?.items ?? []}
        loading={loading}
        skeletonCount={LISTINGS_PAGE_SIZE}
        emptyTitle="No active listings"
        emptyDescription="This agent doesn't have any homes on the market right now."
      />
      <Pagination page={page} totalPages={data?.totalPages ?? 0} onChange={setPage} />
    </div>
  );
}

export default function AgentProfilePage() {
  const { id = '' } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const [writing, setWriting] = useState(false);

  const rawTab = searchParams.get('tab');
  const tab: TabId = TAB_IDS.includes(rawTab as TabId) ? (rawTab as TabId) : 'listings';
  const setTab = (next: string) => {
    const sp = new URLSearchParams(searchParams);
    if (next === 'listings') sp.delete('tab');
    else sp.set('tab', next);
    setSearchParams(sp, { replace: true });
  };

  const { data: agent, loading, error, reload } = useAsync((signal) => api.agents.get(id, signal), [id]);
  const reviewsState = useAsync((signal) => api.agents.reviews(id, signal), [id]);
  const reviews = reviewsState.data ?? [];

  useEffect(() => setWriting(false), [id]);

  if (loading && !agent) return <PageLoader />;

  if (error || !agent) {
    const notFound = isApiError(error) && error.status === 404;
    return (
      <PageContainer documentTitle="Agent not found">
        <EmptyState
          icon={notFound ? 'user' : 'alert'}
          title={notFound ? 'Agent not found' : 'Could not load this agent'}
          description={notFound ? 'This profile may have been removed.' : getErrorMessage(error)}
          action={
            notFound ? (
              <Button to={ROUTES.agents}>Browse agents</Button>
            ) : (
              <Button variant="outline" onClick={() => void reload()}>
                Try again
              </Button>
            )
          }
        />
      </PageContainer>
    );
  }

  const isSelf = user?.id === agent.userId;
  const alreadyReviewed = !!user && reviews.some((r) => r.authorId === user.id);
  const canReview = !!user && !isSelf && !alreadyReviewed;
  // Prefer the live review list for the header once loaded so a new review shows immediately.
  const summary = reviewsState.data ? summarizeReviews(reviews) : null;
  const rating = summary && summary.count > 0 ? summary.average : agent.rating;
  const reviewCount = summary ? summary.count : agent.reviewCount;
  const firstName = agent.user.name.split(' ')[0];

  const onReviewed = (review: Review) => {
    const withAuthor: Review = review.author || !user ? review : { ...review, author: { id: user.id, name: user.name, avatarUrl: user.avatarUrl } };
    reviewsState.setData((prev) => [withAuthor, ...(prev ?? [])]);
    setWriting(false);
  };

  const tabs = [
    { id: 'listings', label: 'Listings', badge: agent.listingCount },
    { id: 'reviews', label: 'Reviews', badge: reviewCount },
    { id: 'about', label: 'About' },
  ];

  return (
    <PageContainer
      documentTitle={`${agent.user.name} · ${agent.agencyName}`}
      breadcrumbs={[
        { label: 'Home', to: ROUTES.home },
        { label: 'Agents', to: ROUTES.agents },
        { label: agent.user.name },
      ]}
    >
      <div className="agent-profile">
        <header className="agent-profile__hero surface">
          <Avatar src={agent.user.avatarUrl ?? undefined} name={agent.user.name} size="xl" />
          <div className="agent-profile__identity">
            <h1 className="agent-profile__name">
              {agent.user.name}
              {agent.verified && (
                <Badge variant="success" size="sm">
                  <Icon name="check" size={12} /> Verified
                </Badge>
              )}
            </h1>
            <p className="agent-profile__agency">{agent.agencyName}</p>
            <Rating value={rating} showValue count={reviewCount} />
            {agent.specialties.length > 0 && (
              <ul className="agent-profile__tags" aria-label="Specialties">
                {agent.specialties.map((s) => (
                  <li key={s}>
                    <Badge variant="primary" size="sm">
                      {s}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <dl className="agent-profile__stats">
            <div className="stat">
              <dt className="stat__label">Experience</dt>
              <dd className="stat__value">
                {agent.yearsExperience} {agent.yearsExperience === 1 ? 'yr' : 'yrs'}
              </dd>
            </div>
            <div className="stat">
              <dt className="stat__label">Listings</dt>
              <dd className="stat__value">{formatNumber(agent.listingCount)}</dd>
            </div>
            <div className="stat">
              <dt className="stat__label">Rating</dt>
              <dd className="stat__value">{rating ? rating.toFixed(1) : '—'}</dd>
            </div>
            <div className="stat">
              <dt className="stat__label">Reviews</dt>
              <dd className="stat__value">{formatNumber(reviewCount)}</dd>
            </div>
          </dl>
        </header>

        <div className="agent-profile__layout">
          <div className="agent-profile__main">
            <Tabs items={tabs} value={tab} onChange={setTab} variant="line" />

            <div className="agent-profile__panel" role="tabpanel" aria-label={tab}>
              {tab === 'listings' && <AgentListings agentId={agent.id} />}

              {tab === 'reviews' && (
                <div className="agent-profile__reviews">
                  {canReview && !writing && (
                    <Button variant="outline" leftIcon="star" onClick={() => setWriting(true)}>
                      Write a review
                    </Button>
                  )}
                  {alreadyReviewed && <p className="text-sm text-muted">Thanks — you've already reviewed {firstName}.</p>}
                  {!user && <ReviewForm agentId={agent.id} agentName={firstName} />}
                  {writing && (
                    <ReviewForm
                      agentId={agent.id}
                      agentName={firstName}
                      onSubmitted={onReviewed}
                      onCancel={() => setWriting(false)}
                      className="surface"
                    />
                  )}
                  {reviewsState.loading && !reviewsState.data ? (
                    <PageLoader />
                  ) : reviewsState.error ? (
                    <EmptyState
                      icon="alert"
                      title="Could not load reviews"
                      action={
                        <Button variant="outline" onClick={() => void reviewsState.reload()}>
                          Try again
                        </Button>
                      }
                    />
                  ) : (
                    <ReviewList reviews={reviews} />
                  )}
                </div>
              )}

              {tab === 'about' && (
                <div className="agent-profile__about">
                  <section>
                    <h2 className="agent-profile__section-title">About {firstName}</h2>
                    <p>
                      {agent.user.name} is a licensed agent with {agent.agencyName}, bringing {agent.yearsExperience}{' '}
                      {agent.yearsExperience === 1 ? 'year' : 'years'} of experience
                      {agent.serviceAreas.length > 0 ? ` across ${agent.serviceAreas.slice(0, 3).join(', ')}` : ''}.
                    </p>
                  </section>
                  <section>
                    <h2 className="agent-profile__section-title">Service areas</h2>
                    {agent.serviceAreas.length ? (
                      <ul className="agent-profile__areas">
                        {agent.serviceAreas.map((a) => (
                          <li key={a}>
                            <Icon name="map-pin" size={16} />
                            {a}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted">Not specified.</p>
                    )}
                  </section>
                  <section>
                    <h2 className="agent-profile__section-title">Specialties</h2>
                    {agent.specialties.length ? (
                      <ul className="agent-profile__tags">
                        {agent.specialties.map((s) => (
                          <li key={s}>
                            <Badge variant="neutral">{s}</Badge>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted">Not specified.</p>
                    )}
                  </section>
                  <section>
                    <h2 className="agent-profile__section-title">License</h2>
                    <p className="text-muted">#{agent.licenseNumber}</p>
                  </section>
                </div>
              )}
            </div>
          </div>

          <aside className="agent-profile__sidebar">
            <div className="property-detail__sticky">
              <AgentContactCard agent={agent} hideProfileLink />
            </div>
          </aside>
        </div>
      </div>
      <CompareTray />
    </PageContainer>
  );
}
