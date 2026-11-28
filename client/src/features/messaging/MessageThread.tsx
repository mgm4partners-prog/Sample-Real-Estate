import { useLayoutEffect, useMemo, useRef } from 'react';
import { Button, Icon, Spinner } from '@/components/ui';
import { formatDateTime, formatTime } from '@/utils/format';
import { cn } from '@/utils/classNames';
import { groupMessages, type ThreadMessage } from './threadUtils';

export interface MessageThreadProps {
  messages: ThreadMessage[];
  myId?: string;
  loading?: boolean;
  hasOlder?: boolean;
  loadingOlder?: boolean;
  onLoadOlder?: () => void;
  onRetry?: (message: ThreadMessage) => void;
  onDiscard?: (message: ThreadMessage) => void;
}

/**
 * Scrollable message list. Sticks to the bottom when new messages arrive while the user is
 * already near the bottom; preserves scroll position when older messages are prepended.
 */
export function MessageThread({
  messages,
  myId,
  loading,
  hasOlder,
  loadingOlder,
  onLoadOlder,
  onRetry,
  onDiscard,
}: MessageThreadProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const prevFirstId = useRef<string | undefined>(undefined);
  const prevHeight = useRef(0);
  const groups = useMemo(() => groupMessages(messages, myId), [messages, myId]);

  const lastMessage = messages[messages.length - 1];
  const lastId = lastMessage?.clientId ?? lastMessage?.id;
  const lastIsMine = lastMessage?.senderId === myId;

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const firstId = messages[0]?.id;
    const prevIndex = prevFirstId.current ? messages.findIndex((m) => m.id === prevFirstId.current) : -1;
    if (prevIndex > 0) {
      // Older messages were prepended: keep the same content in view.
      el.scrollTop += el.scrollHeight - prevHeight.current;
    } else if (prevIndex === -1 || nearBottom.current || lastIsMine) {
      // First load / switched conversation, or the user is following the conversation.
      el.scrollTop = el.scrollHeight;
      nearBottom.current = true;
    }
    prevFirstId.current = firstId;
    prevHeight.current = el.scrollHeight;
  }, [messages, lastId, lastIsMine]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (el.scrollTop < 40 && hasOlder && !loadingOlder) onLoadOlder?.();
  };

  if (loading && messages.length === 0) {
    return (
      <div className="message-thread message-thread--loading">
        <Spinner label="Loading messages" />
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      className="message-thread"
      onScroll={onScroll}
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      aria-label="Messages"
    >
      {hasOlder && (
        <div className="message-thread__older">
          <Button size="sm" variant="ghost" loading={loadingOlder} onClick={onLoadOlder}>
            Load earlier messages
          </Button>
        </div>
      )}
      {messages.length === 0 && (
        <p className="message-thread__empty text-sm text-muted">No messages yet. Say hello!</p>
      )}
      {groups.map((group) => (
        <section key={group.dayKey} className="message-thread__day" aria-label={group.dayLabel}>
          <div className="message-thread__day-label">
            <span>{group.dayLabel}</span>
          </div>
          {group.runs.map((run, ri) => (
            <div key={ri} className={cn('message-run', run.mine ? 'message-run--mine' : 'message-run--theirs')}>
              {run.messages.map((m, mi) => {
                const isLast = mi === run.messages.length - 1;
                return (
                  <div
                    key={m.clientId ?? m.id}
                    className={cn(
                      'message-bubble',
                      m.pending === 'sending' && 'message-bubble--sending',
                      m.pending === 'failed' && 'message-bubble--failed',
                    )}
                  >
                    <p className="message-bubble__body">{m.body}</p>
                    {isLast && (
                      <span className="message-bubble__meta" title={formatDateTime(m.createdAt)}>
                        {m.pending === 'sending' ? (
                          'Sending…'
                        ) : m.pending === 'failed' ? (
                          <span className="message-bubble__failed">
                            <Icon name="alert" size={12} /> Not sent ·{' '}
                            <button type="button" className="btn btn--link btn--sm" onClick={() => onRetry?.(m)}>
                              Retry
                            </button>{' '}
                            ·{' '}
                            <button type="button" className="btn btn--link btn--sm" onClick={() => onDiscard?.(m)}>
                              Discard
                            </button>
                          </span>
                        ) : (
                          <>
                            {formatTime(m.createdAt)}
                            {run.mine && m.readAt && <span className="message-bubble__read"> · Read</span>}
                          </>
                        )}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
