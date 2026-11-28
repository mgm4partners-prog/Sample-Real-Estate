import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Conversation } from '@shared/types';
import { api, getErrorMessage, isAbortError } from '@/api';
import { Avatar, Button, EmptyState, IconButton } from '@/components/ui';
import { PageContainer } from '@/components/layout';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useBreakpoint } from '@/hooks';
import { ROUTES } from '@/App';
import { useDashboard } from '@/features/dashboard';
import {
  ConversationList,
  MessageComposer,
  MessageThread,
  confirmOptimistic,
  markFailed,
  mergeMessages,
  otherParticipant,
  totalUnread,
  usePolling,
  type ThreadMessage,
} from '@/features/messaging';
import { cn } from '@/utils/classNames';

const POLL_MS = 10_000;
const PAGE_SIZE_HINT = 30; // server page size; fewer results means we reached the beginning

let tempSeq = 0;

export default function MessagesPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { isMobile } = useBreakpoint();
  const { setCount } = useDashboard();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState<string | null>(null);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const activeIdRef = useRef(conversationId);
  activeIdRef.current = conversationId;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  // Keep the sidebar badge in sync with the conversation list.
  useEffect(() => {
    if (!listLoading) setCount('messages', totalUnread(conversations));
  }, [conversations, listLoading, setCount]);

  const active = conversations.find((c) => c.id === conversationId);
  const other = active ? otherParticipant(active, user?.id) : undefined;

  const loadConversations = useCallback(async () => {
    try {
      const list = await api.messages.conversations();
      // The open conversation is being read right now; don't flash a badge for it.
      const adjusted = list.map((c) => (c.id === activeIdRef.current ? { ...c, unreadCount: 0 } : c));
      setConversations(adjusted);
      setListError(null);
    } catch (e) {
      if (!isAbortError(e)) setListError(getErrorMessage(e, 'Could not load conversations'));
    } finally {
      setListLoading(false);
    }
  }, []);

  const markRead = useCallback(async (id: string) => {
    setConversations((list) => list.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)));
    try {
      await api.messages.markRead(id);
    } catch {
      /* non-critical: the badge resyncs on the next poll */
    }
  }, []);

  const fetchLatest = useCallback(async () => {
    const id = activeIdRef.current;
    if (!id) return;
    const latest = await api.messages.list(id);
    if (activeIdRef.current !== id) return; // switched conversation meanwhile
    const known = new Set(messagesRef.current.map((m) => m.id));
    const incoming = latest.filter((m) => !known.has(m.id) && m.senderId !== user?.id);
    setMessages((cur) => mergeMessages(cur, latest));
    if (incoming.length > 0) void markRead(id);
  }, [markRead, user?.id]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  // Load the selected thread.
  useEffect(() => {
    setMessages([]);
    setHasOlder(false);
    setThreadError(null);
    if (!conversationId) return;
    const controller = new AbortController();
    setThreadLoading(true);
    api.messages
      .list(conversationId, {}, controller.signal)
      .then((list) => {
        setMessages(mergeMessages([], list));
        setHasOlder(list.length >= PAGE_SIZE_HINT);
        void markRead(conversationId);
      })
      .catch((e: unknown) => {
        if (!isAbortError(e)) setThreadError(getErrorMessage(e, 'Could not load messages'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setThreadLoading(false);
      });
    return () => controller.abort();
  }, [conversationId, markRead]);

  // 10s polling for new messages and conversation list updates.
  usePolling(
    async () => {
      await Promise.all([loadConversations(), fetchLatest()]);
    },
    POLL_MS,
    !!user,
  );

  const loadOlder = async () => {
    const id = conversationId;
    const oldest = messages.find((m) => !m.pending);
    if (!id || !oldest || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const older = await api.messages.list(id, { before: oldest.id });
      if (activeIdRef.current !== id) return;
      setMessages((cur) => mergeMessages(cur, older));
      setHasOlder(older.length >= PAGE_SIZE_HINT);
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not load earlier messages'));
    } finally {
      setLoadingOlder(false);
    }
  };

  const deliver = async (id: string, clientId: string, body: string) => {
    try {
      const saved = await api.messages.send(id, body);
      if (activeIdRef.current === id) setMessages((cur) => confirmOptimistic(cur, clientId, saved));
      setConversations((list) =>
        list.map((c) => (c.id === id ? { ...c, lastMessage: saved, updatedAt: saved.createdAt } : c)),
      );
    } catch (e) {
      if (activeIdRef.current === id) setMessages((cur) => markFailed(cur, clientId));
      toast.error(getErrorMessage(e, 'Message not sent'));
    }
  };

  const send = (body: string) => {
    if (!conversationId || !user) return;
    const clientId = `temp-${Date.now()}-${tempSeq++}`;
    const optimistic: ThreadMessage = {
      id: clientId,
      clientId,
      conversationId,
      senderId: user.id,
      body,
      readAt: null,
      createdAt: new Date().toISOString(),
      pending: 'sending',
    };
    setMessages((cur) => [...cur, optimistic]);
    void deliver(conversationId, clientId, body);
  };

  const retry = (m: ThreadMessage) => {
    if (!conversationId || !m.clientId) return;
    const clientId = m.clientId;
    setMessages((cur) => cur.map((x) => (x.clientId === clientId ? { ...x, pending: 'sending', createdAt: new Date().toISOString() } : x)));
    void deliver(conversationId, clientId, m.body);
  };

  const discard = (m: ThreadMessage) => setMessages((cur) => cur.filter((x) => x.clientId !== m.clientId));

  const showList = !isMobile || !conversationId;
  const showThread = !isMobile || !!conversationId;
  const unknownConversation = !!conversationId && !listLoading && !active && !threadLoading && !!threadError;

  return (
    <PageContainer title="Messages" size="full" documentTitle={other ? `Messages · ${other.name}` : 'Messages'}>
      <div className={cn('messages-layout', conversationId && 'messages-layout--thread-open')}>
        {showList && (
          <div className="messages-layout__list">
            {listError && conversations.length === 0 ? (
              <EmptyState icon="alert" title="Could not load conversations" description={listError}
                action={<Button size="sm" onClick={() => void loadConversations()}>Retry</Button>} />
            ) : (
              <ConversationList conversations={conversations} activeId={conversationId} myId={user?.id} loading={listLoading} />
            )}
          </div>
        )}
        {showThread && (
          <section className="messages-layout__thread" aria-label="Conversation">
            {!conversationId ? (
              <EmptyState
                icon="chat"
                title="Select a conversation"
                description="Message agents about listings, or reply to buyers who contacted you."
                action={<Button to={ROUTES.agents} variant="outline">Find an agent</Button>}
              />
            ) : unknownConversation ? (
              <EmptyState icon="alert" title="Conversation unavailable" description={threadError ?? undefined}
                action={<Button onClick={() => navigate(ROUTES.messages)}>Back to messages</Button>} />
            ) : (
              <>
                <header className="thread-header">
                  {isMobile && (
                    <IconButton icon="chevron-left" label="Back to conversations" variant="ghost" onClick={() => navigate(ROUTES.messages)} />
                  )}
                  <Avatar src={other?.avatarUrl ?? undefined} name={other?.name ?? '…'} size="md" />
                  <div className="thread-header__text">
                    <h2 className="thread-header__name">{other?.name ?? 'Conversation'}</h2>
                    {active?.propertyId && (
                      <Link to={ROUTES.property(active.propertyId)} className="text-sm">
                        About a listing
                      </Link>
                    )}
                  </div>
                </header>
                {threadError && messages.length === 0 ? (
                  <EmptyState icon="alert" title="Could not load messages" description={threadError} />
                ) : (
                  <MessageThread
                    messages={messages}
                    myId={user?.id}
                    loading={threadLoading}
                    hasOlder={hasOlder}
                    loadingOlder={loadingOlder}
                    onLoadOlder={() => void loadOlder()}
                    onRetry={retry}
                    onDiscard={discard}
                  />
                )}
                <MessageComposer onSend={send} resetKey={conversationId} disabled={threadLoading} />
              </>
            )}
          </section>
        )}
      </div>
    </PageContainer>
  );
}
