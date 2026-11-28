import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { AgentProfile, Conversation, Property } from '@shared';
import { api } from '@/api';
import { getErrorMessage } from '@/api/http';
import { Avatar, Button, Icon, Rating, TextArea } from '@/components/ui';
import { ROUTES } from '@/App';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/utils/classNames';
import '@/styles/features.css';

export interface AgentContactCardProps {
  agent: AgentProfile;
  /** Listing the conversation is about, if any. */
  property?: Pick<Property, 'id' | 'title'>;
  /** Show a "Schedule a tour" button that calls this. */
  onScheduleTour?: () => void;
  /** Hide the "View profile" link (on the profile page itself). */
  hideProfileLink?: boolean;
  className?: string;
}

const MESSAGE_MAX = 1000;

/** Format a raw phone string as (555) 123-4567 when it is a 10-digit US number. */
export function formatPhone(raw: string | null | undefined): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  const local = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
  if (local.length !== 10) return raw;
  return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
}

export function telHref(raw: string): string {
  return `tel:${raw.replace(/[^\d+]/g, '')}`;
}

export function AgentContactCard({ agent, property, onScheduleTour, hideProfileLink = false, className }: AgentContactCardProps) {
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [composing, setComposing] = useState(false);
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [revealPhone, setRevealPhone] = useState(false);

  const isSelf = user?.id === agent.userId;
  const phone = agent.user.phone ?? '';

  const openComposer = () => {
    if (!isAuthenticated) {
      toast.info('Sign in to message agents directly.');
      navigate(ROUTES.login(location.pathname + location.search));
      return;
    }
    setBody(property ? `Hi ${agent.user.name.split(' ')[0]}, I have a question about "${property.title}".` : '');
    setError(undefined);
    setComposing(true);
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (text.length < 2) {
      setError('Write a message first');
      return;
    }
    setSending(true);
    try {
      const conv = await api.messages.start({ recipientId: agent.userId, propertyId: property?.id, body: text });
      setConversation(conv);
      setComposing(false);
      toast.success(`Your message is on its way to ${agent.user.name}.`, 'Message sent');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not send your message.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <aside className={cn('agent-contact', className)} aria-label={`Contact ${agent.user.name}`}>
      <div className="agent-contact__header">
        <Avatar src={agent.user.avatarUrl ?? undefined} name={agent.user.name} size="lg" />
        <div className="agent-contact__identity">
          <span className="agent-contact__eyebrow">Listing agent</span>
          <strong className="agent-contact__name">
            {agent.user.name}
            {agent.verified && (
              <span className="agent-card__verified" title="Verified agent">
                <Icon name="check" size={12} strokeWidth={3} />
                <span className="sr-only">Verified</span>
              </span>
            )}
          </strong>
          <span className="agent-contact__agency">{agent.agencyName}</span>
          <Rating value={agent.rating} showValue count={agent.reviewCount} />
        </div>
      </div>

      <ul className="agent-contact__channels">
        {phone && (
          <li>
            <Icon name="phone" size={16} />
            {revealPhone ? (
              <a href={telHref(phone)}>{formatPhone(phone)}</a>
            ) : (
              <button type="button" className="agent-contact__reveal" onClick={() => setRevealPhone(true)}>
                {formatPhone(phone).slice(0, 6)}… Show number
              </button>
            )}
          </li>
        )}
        <li>
          <Icon name="mail" size={16} />
          <a href={`mailto:${agent.user.email}${property ? `?subject=${encodeURIComponent(property.title)}` : ''}`} className="truncate">
            {agent.user.email}
          </a>
        </li>
        <li>
          <Icon name="info" size={16} />
          <span className="text-muted">License #{agent.licenseNumber}</span>
        </li>
      </ul>

      {conversation ? (
        <div className="agent-contact__sent" role="status">
          <Icon name="check" size={18} />
          <span>Message sent.</span>
          <Link to={ROUTES.conversation(conversation.id)}>Open conversation</Link>
        </div>
      ) : composing ? (
        <form className="agent-contact__composer" onSubmit={send} noValidate>
          <TextArea
            label="Your message"
            rows={4}
            maxLength={MESSAGE_MAX}
            showCount
            value={body}
            error={error}
            autoFocus
            onChange={(e) => {
              setBody(e.target.value);
              if (error) setError(undefined);
            }}
          />
          <div className="cluster cluster--end">
            <Button variant="ghost" size="sm" onClick={() => setComposing(false)} disabled={sending}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={sending} leftIcon="chat">
              Send
            </Button>
          </div>
        </form>
      ) : (
        <div className="agent-contact__actions">
          {!isSelf && (
            <Button fullWidth leftIcon="chat" onClick={openComposer}>
              Message {agent.user.name.split(' ')[0]}
            </Button>
          )}
          {onScheduleTour && !isSelf && (
            <Button fullWidth variant="outline" leftIcon="calendar" onClick={onScheduleTour}>
              Schedule a tour
            </Button>
          )}
          {phone && (
            <Button fullWidth variant="ghost" leftIcon="phone" href={telHref(phone)} className="show-mobile">
              Call agent
            </Button>
          )}
        </div>
      )}

      {!hideProfileLink && (
        <Link to={ROUTES.agent(agent.id)} className="agent-contact__profile-link">
          View {agent.listingCount} {agent.listingCount === 1 ? 'listing' : 'listings'} & reviews
          <Icon name="chevron-right" size={16} />
        </Link>
      )}
    </aside>
  );
}
