import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { IconButton } from '@/components/ui';

export interface MessageComposerProps {
  onSend: (body: string) => void;
  disabled?: boolean;
  placeholder?: string;
  maxLength?: number;
  /** Changing this resets and refocuses the composer (e.g. the conversation id). */
  resetKey?: string;
}

/** Auto-growing textarea; Enter sends, Shift+Enter inserts a newline. */
export function MessageComposer({
  onSend,
  disabled,
  placeholder = 'Write a message…',
  maxLength = 4000,
  resetKey,
}: MessageComposerProps) {
  const [body, setBody] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setBody('');
    ref.current?.focus();
  }, [resetKey]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [body]);

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const text = body.trim();
    if (!text || disabled) return;
    onSend(text);
    setBody('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form className="message-composer" onSubmit={submit}>
      <label htmlFor="message-composer-input" className="sr-only">
        Message
      </label>
      <textarea
        id="message-composer-input"
        ref={ref}
        className="textarea message-composer__input"
        rows={1}
        value={body}
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <IconButton
        icon="chevron-right"
        label="Send message"
        variant="primary"
        type="submit"
        disabled={disabled || !body.trim()}
      />
    </form>
  );
}
