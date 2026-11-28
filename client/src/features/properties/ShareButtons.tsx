import { useState } from 'react';
import { Button, IconButton } from '@/components/ui';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/utils/classNames';

export interface ShareButtonsProps {
  title: string;
  /** Absolute URL; defaults to the current page. */
  url?: string;
  text?: string;
  className?: string;
}

export function buildShareLinks(url: string, title: string, text = '') {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const body = encodeURIComponent(`${text ? `${text}\n\n` : ''}${url}`);
  return {
    email: `mailto:?subject=${t}&body=${body}`,
    x: `https://twitter.com/intent/tweet?url=${u}&text=${t}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
  };
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to legacy path */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function ShareButtons({ title, url, text, className }: ShareButtonsProps) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const shareUrl = url ?? (typeof window !== 'undefined' ? window.location.href : '');
  const links = buildShareLinks(shareUrl, title, text);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const onCopy = async () => {
    const ok = await copyText(shareUrl);
    if (ok) {
      setCopied(true);
      toast.success('Link copied to clipboard');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      toast.error('Could not copy the link. Please copy it from the address bar.');
    }
  };

  const onNativeShare = async () => {
    try {
      await navigator.share({ title, text, url: shareUrl });
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') onCopy();
    }
  };

  return (
    <div className={cn('share-buttons', className)}>
      {canNativeShare && (
        <Button variant="outline" size="sm" leftIcon="external" onClick={onNativeShare}>
          Share
        </Button>
      )}
      <Button variant="outline" size="sm" leftIcon={copied ? 'check' : 'external'} onClick={onCopy}>
        {copied ? 'Copied' : 'Copy link'}
      </Button>
      <IconButton icon="mail" label="Share by email" size="sm" variant="ghost" onClick={() => (window.location.href = links.email)} />
      <a className="share-buttons__link" href={links.x} target="_blank" rel="noopener noreferrer" aria-label="Share on X">
        X
      </a>
      <a className="share-buttons__link" href={links.facebook} target="_blank" rel="noopener noreferrer" aria-label="Share on Facebook">
        f
      </a>
      <a className="share-buttons__link" href={links.linkedin} target="_blank" rel="noopener noreferrer" aria-label="Share on LinkedIn">
        in
      </a>
    </div>
  );
}
