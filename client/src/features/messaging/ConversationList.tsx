import { useMemo, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Conversation } from '@shared/types';
import { Avatar, Input, Skeleton } from '@/components/ui';
import { ROUTES } from '@/App';
import { formatRelativeTime, truncate } from '@/utils/format';
import { cn } from '@/utils/classNames';
import { otherParticipant, sortConversations } from './threadUtils';

export interface ConversationListProps {
  conversations: Conversation[];
  activeId?: string;
  myId?: string;
  loading?: boolean;
}

/** Searchable list of conversations with last message preview and unread badges. */
export function ConversationList({ conversations, activeId, myId, loading }: ConversationListProps) {
  const [query, setQuery] = useState('');

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = sortConversations(conversations);
    if (!q) return sorted;
    return sorted.filter((c) => {
      const other = otherParticipant(c, myId);
      return (
        other?.name.toLowerCase().includes(q) ||
        c.lastMessage?.body.toLowerCase().includes(q)
      );
    });
  }, [conversations, query, myId]);

  return (
    <div className="conversation-list">
      <div className="conversation-list__search">
        <Input
          label="Search conversations"
          className="conversation-list__input"
          leftIcon="search"
          value={query}
          placeholder="Search by name or message"
          onChange={(e: ChangeEvent<HTMLInputElement>) => setQuery(e.target.value)}
        />
      </div>
      {loading && conversations.length === 0 ? (
        <ul className="conversation-list__items" aria-busy="true">
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="conversation-list__skeleton">
              <Skeleton variant="circle" width={40} height={40} />
              <div className="flex-1">
                <Skeleton variant="text" width="50%" />
                <Skeleton variant="text" width="80%" />
              </div>
            </li>
          ))}
        </ul>
      ) : visible.length === 0 ? (
        <p className="conversation-list__empty text-sm text-muted">
          {query ? 'No conversations match your search.' : 'No conversations yet.'}
        </p>
      ) : (
        <ul className="conversation-list__items">
          {visible.map((c) => {
            const other = otherParticipant(c, myId);
            const unread = c.unreadCount > 0;
            const fromMe = c.lastMessage?.senderId === myId;
            return (
              <li key={c.id}>
                <Link
                  to={ROUTES.conversation(c.id)}
                  className={cn(
                    'conversation-list__item',
                    c.id === activeId && 'conversation-list__item--active',
                    unread && 'conversation-list__item--unread',
                  )}
                  aria-current={c.id === activeId ? 'page' : undefined}
                >
                  <Avatar src={other?.avatarUrl ?? undefined} name={other?.name ?? 'Unknown'} size="md" />
                  <span className="conversation-list__text">
                    <span className="conversation-list__row">
                      <span className="conversation-list__name truncate">{other?.name ?? 'Unknown'}</span>
                      <time className="conversation-list__time" dateTime={c.lastMessage?.createdAt ?? c.updatedAt}>
                        {formatRelativeTime(c.lastMessage?.createdAt ?? c.updatedAt)}
                      </time>
                    </span>
                    <span className="conversation-list__row">
                      <span className="conversation-list__preview truncate">
                        {c.lastMessage ? `${fromMe ? 'You: ' : ''}${truncate(c.lastMessage.body, 80)}` : 'No messages yet'}
                      </span>
                      {unread && (
                        <span className="conversation-list__badge">
                          {c.unreadCount > 99 ? '99+' : c.unreadCount}
                          <span className="sr-only"> unread</span>
                        </span>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
