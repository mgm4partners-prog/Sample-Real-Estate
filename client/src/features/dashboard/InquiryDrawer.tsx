import { useEffect, useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Inquiry, InquiryStatus } from '@shared/types';
import { api, getErrorMessage } from '@/api';
import { Badge, Button, Drawer, Icon, TextArea } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { ROUTES } from '@/App';
import { formatDateTime, formatPrice, formatRelativeTime } from '@/utils/format';
import { INQUIRY_STATUS_LABELS, STATUS_BADGE_VARIANT } from '@/utils/labels';

export interface InquiryDrawerProps {
  inquiry: Inquiry | null;
  onClose: () => void;
  onStatusChange: (inquiry: Inquiry, status: InquiryStatus) => Promise<void>;
}

const STATUSES: InquiryStatus[] = ['new', 'contacted', 'closed'];

/** Side panel with the full inquiry, contact details, status controls and a reply composer. */
export function InquiryDrawer({ inquiry, onClose, onStatusChange }: InquiryDrawerProps) {
  const toast = useToast();
  const navigate = useNavigate();
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [updating, setUpdating] = useState<InquiryStatus | null>(null);

  useEffect(() => {
    if (!inquiry) return;
    const firstName = inquiry.name.split(/\s+/)[0] ?? '';
    setReply(
      `Hi ${firstName},\n\nThanks for your interest in ${inquiry.property?.title ?? 'the property'}. `,
    );
  }, [inquiry?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!inquiry) return <Drawer open={false} onClose={onClose} />;

  const canMessage = !!inquiry.userId;

  const setStatus = async (status: InquiryStatus) => {
    if (status === inquiry.status) return;
    setUpdating(status);
    try {
      await onStatusChange(inquiry, status);
    } finally {
      setUpdating(null);
    }
  };

  const sendReply = async () => {
    const body = reply.trim();
    if (!body || !inquiry.userId) return;
    setSending(true);
    try {
      const conversation = await api.messages.start({
        recipientId: inquiry.userId,
        propertyId: inquiry.propertyId,
        body,
      });
      if (inquiry.status === 'new') await onStatusChange(inquiry, 'contacted');
      toast.success('Reply sent');
      onClose();
      navigate(ROUTES.conversation(conversation.id));
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not send the reply'));
    } finally {
      setSending(false);
    }
  };

  const mailto = `mailto:${inquiry.email}?subject=${encodeURIComponent(
    `Re: ${inquiry.property?.title ?? 'Your inquiry'}`,
  )}&body=${encodeURIComponent(reply)}`;

  return (
    <Drawer
      open={!!inquiry}
      onClose={onClose}
      title="Inquiry"
      side="right"
      width={480}
      footer={
        canMessage ? (
          <div className="cluster cluster--end">
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            <Button leftIcon="chat" onClick={sendReply} loading={sending} disabled={!reply.trim()}>
              Send reply
            </Button>
          </div>
        ) : (
          <div className="cluster cluster--end">
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            <Button leftIcon="mail" href={mailto}>
              Reply by email
            </Button>
          </div>
        )
      }
    >
      <div className="inquiry-detail">
        <header className="inquiry-detail__header">
          <div>
            <h3 className="inquiry-detail__name">{inquiry.name}</h3>
            <p className="text-sm text-muted" title={formatDateTime(inquiry.createdAt)}>
              Received {formatRelativeTime(inquiry.createdAt)}
            </p>
          </div>
          <Badge variant={STATUS_BADGE_VARIANT[inquiry.status]}>{INQUIRY_STATUS_LABELS[inquiry.status]}</Badge>
        </header>

        <ul className="inquiry-detail__contact">
          <li>
            <Icon name="mail" size={16} />
            <a href={`mailto:${inquiry.email}`}>{inquiry.email}</a>
          </li>
          {inquiry.phone && (
            <li>
              <Icon name="phone" size={16} />
              <a href={`tel:${inquiry.phone}`}>{inquiry.phone}</a>
            </li>
          )}
        </ul>

        {inquiry.property && (
          <Link to={ROUTES.property(inquiry.property.slug)} className="inquiry-detail__property">
            {inquiry.property.images[0] && (
              <img src={inquiry.property.images[0].url} alt="" className="inquiry-detail__thumb" />
            )}
            <span>
              <span className="inquiry-detail__property-title">{inquiry.property.title}</span>
              <span className="text-sm text-muted">{formatPrice(inquiry.property.price)}</span>
            </span>
            <Icon name="external" size={16} />
          </Link>
        )}

        <blockquote className="inquiry-detail__message">{inquiry.message}</blockquote>

        <div className="inquiry-detail__status" role="group" aria-label="Inquiry status">
          <span className="text-sm font-medium">Status</span>
          <div className="cluster">
            {STATUSES.map((s) => (
              <Button
                key={s}
                size="sm"
                variant={s === inquiry.status ? 'primary' : 'outline'}
                aria-pressed={s === inquiry.status}
                loading={updating === s}
                disabled={updating !== null}
                onClick={() => setStatus(s)}
              >
                {INQUIRY_STATUS_LABELS[s]}
              </Button>
            ))}
          </div>
        </div>

        <TextArea
          label={canMessage ? 'Reply via message' : 'Draft a reply'}
          hint={
            canMessage
              ? 'Starts a conversation in Messages and marks the inquiry as contacted.'
              : 'This person is not signed up, so reply by email instead.'
          }
          value={reply}
          rows={6}
          maxLength={2000}
          showCount
          onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setReply(e.target.value)}
        />
      </div>
    </Drawer>
  );
}
