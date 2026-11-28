import { memo } from 'react';
import { Link } from 'react-router-dom';
import type { AgentProfile } from '@shared';
import { Avatar, Badge, Button, Icon, Rating, Skeleton } from '@/components/ui';
import { ROUTES } from '@/App';
import { cn } from '@/utils/classNames';
import '@/styles/features.css';

export interface AgentCardProps {
  agent: AgentProfile;
  /** 'grid' is the directory card; 'row' is a compact horizontal variant. */
  variant?: 'grid' | 'row';
  className?: string;
}

const MAX_TAGS = 3;

function AgentCardBase({ agent, variant = 'grid', className }: AgentCardProps) {
  const href = ROUTES.agent(agent.id);
  const areas = agent.serviceAreas.slice(0, MAX_TAGS);
  const extraAreas = agent.serviceAreas.length - areas.length;

  return (
    <article className={cn('agent-card', `agent-card--${variant}`, className)}>
      <Link to={href} className="agent-card__avatar-link" tabIndex={-1} aria-hidden="true">
        <Avatar src={agent.user.avatarUrl ?? undefined} name={agent.user.name} size={variant === 'grid' ? 'xl' : 'lg'} />
      </Link>

      <div className="agent-card__body">
        <h3 className="agent-card__name">
          <Link to={href} className="agent-card__link">
            {agent.user.name}
          </Link>
          {agent.verified && (
            <span className="agent-card__verified" title="Verified agent">
              <Icon name="check" size={12} strokeWidth={3} />
              <span className="sr-only">Verified</span>
            </span>
          )}
        </h3>
        <p className="agent-card__agency">{agent.agencyName}</p>

        <div className="agent-card__rating">
          <Rating value={agent.rating} showValue count={agent.reviewCount} />
        </div>

        <ul className="agent-card__stats">
          <li>
            <strong>{agent.listingCount}</strong> {agent.listingCount === 1 ? 'listing' : 'listings'} active
          </li>
          <li>
            <strong>{agent.yearsExperience}</strong> {agent.yearsExperience === 1 ? 'year' : 'years'} exp.
          </li>
        </ul>

        {areas.length > 0 && (
          <ul className="agent-card__tags" aria-label="Service areas">
            {areas.map((a) => (
              <li key={a}>
                <Badge variant="neutral" size="sm">
                  {a}
                </Badge>
              </li>
            ))}
            {extraAreas > 0 && (
              <li>
                <Badge variant="neutral" size="sm">
                  +{extraAreas}
                </Badge>
              </li>
            )}
          </ul>
        )}
      </div>

      <div className="agent-card__actions">
        <Button to={href} variant={variant === 'grid' ? 'outline' : 'secondary'} size="sm" fullWidth={variant === 'grid'}>
          View profile
        </Button>
      </div>
    </article>
  );
}

export const AgentCard = memo(AgentCardBase);

export function AgentCardSkeleton() {
  return (
    <div className="agent-card agent-card--grid agent-card--skeleton" aria-hidden="true">
      <Skeleton variant="circle" width={72} height={72} />
      <div className="agent-card__body">
        <Skeleton variant="text" width="60%" />
        <Skeleton variant="text" width="45%" />
        <Skeleton variant="text" lines={2} />
      </div>
    </div>
  );
}
