import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AgentProfile } from '@shared/types';
import { api, getErrorMessage } from '@/api';
import { Avatar, Badge, Button, EmptyState, PageLoader } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { useAsync } from '@/hooks';
import { ROUTES } from '@/App';
import { pluralize } from '@/utils/format';

/** Max agents scanned for the queue; the agents endpoint has no "unverified" filter. */
const SCAN_SIZE = 100;

export interface AgentVerificationQueueProps {
  /** Reports the number of agents awaiting verification (for the tab badge). */
  onCountChange?: (count: number) => void;
}

/** Lists unverified agent profiles with their credentials and a one-click verify action. */
export function AgentVerificationQueue({ onCountChange }: AgentVerificationQueueProps) {
  const toast = useToast();
  const [verifying, setVerifying] = useState<string | null>(null);
  const [showVerified, setShowVerified] = useState(false);

  const { data, loading, error, reload, setData } = useAsync(
    (signal) => api.agents.list({ page: 1, pageSize: SCAN_SIZE }, signal),
    [],
  );

  const pendingCount = (data?.items ?? []).filter((a) => !a.verified).length;
  useEffect(() => {
    if (data) onCountChange?.(pendingCount);
  }, [data, pendingCount, onCountChange]);

  const agents = useMemo(() => {
    const items = data?.items ?? [];
    const list = showVerified ? items : items.filter((a) => !a.verified);
    // Most experienced first: those are the quickest to vet against the license registry.
    return [...list].sort((a, b) => Number(a.verified) - Number(b.verified) || b.yearsExperience - a.yearsExperience);
  }, [data, showVerified]);

  const verify = async (agent: AgentProfile) => {
    setVerifying(agent.id);
    try {
      const updated = await api.admin.verifyAgent(agent.id);
      setData((d) =>
        d ? { ...d, items: d.items.map((a) => (a.id === agent.id ? { ...a, ...updated, verified: true } : a)) } : d,
      );
      toast.success(`${agent.user.name} is now verified`);
    } catch (e) {
      toast.error(getErrorMessage(e, 'Verification failed'));
    } finally {
      setVerifying(null);
    }
  };

  if (loading && !data) return <PageLoader />;
  if (error) {
    return (
      <EmptyState
        icon="alert"
        title="Could not load agents"
        description={error.message}
        action={<Button onClick={() => void reload()}>Try again</Button>}
      />
    );
  }

  return (
    <div className="verification-queue">
      <div className="toolbar">
        <p className="text-sm text-muted">
          {pendingCount === 0 ? 'No agents are waiting for verification.' : `${pluralize(pendingCount, 'agent')} awaiting verification.`}
          {data && data.total > SCAN_SIZE && ` Showing the first ${SCAN_SIZE} of ${data.total} agents.`}
        </p>
        <label className="toolbar__toggle text-sm">
          <input type="checkbox" checked={showVerified} onChange={(e) => setShowVerified(e.target.checked)} /> Show verified agents
        </label>
      </div>

      {agents.length === 0 ? (
        <EmptyState icon="check" title="All caught up" description="Every agent profile has been reviewed." />
      ) : (
        <ul className="verification-queue__list">
          {agents.map((agent) => (
            <li key={agent.id} className="verification-card">
              <div className="verification-card__head">
                <Avatar src={agent.user.avatarUrl ?? undefined} name={agent.user.name} size="lg" />
                <div className="verification-card__who">
                  <Link to={ROUTES.agent(agent.id)} className="verification-card__name">
                    {agent.user.name}
                  </Link>
                  <span className="text-sm text-muted">{agent.agencyName || 'Independent'}</span>
                  <a href={`mailto:${agent.user.email}`} className="text-sm">{agent.user.email}</a>
                </div>
                {agent.verified ? <Badge variant="success" dot>Verified</Badge> : <Badge variant="warning" dot>Pending</Badge>}
              </div>
              <dl className="verification-card__facts">
                <div><dt>License</dt><dd className="font-mono">{agent.licenseNumber || '—'}</dd></div>
                <div><dt>Experience</dt><dd>{pluralize(agent.yearsExperience, 'year')}</dd></div>
                <div><dt>Listings</dt><dd>{agent.listingCount}</dd></div>
                <div><dt>Areas</dt><dd>{agent.serviceAreas.join(', ') || '—'}</dd></div>
              </dl>
              {agent.specialties.length > 0 && (
                <div className="cluster">
                  {agent.specialties.map((s) => <span key={s} className="chip">{s}</span>)}
                </div>
              )}
              {!agent.verified && (
                <div className="verification-card__actions">
                  {!agent.licenseNumber && <span className="text-sm text-danger">No license number on file</span>}
                  <Button
                    size="sm"
                    leftIcon="check"
                    loading={verifying === agent.id}
                    disabled={verifying !== null || !agent.licenseNumber}
                    onClick={() => verify(agent)}
                  >
                    Verify agent
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
