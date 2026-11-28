import { useState, type ReactNode } from 'react';
import { Button, Modal } from '@/components/ui';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /** May return a promise; the confirm button shows a spinner until it settles. */
  onConfirm: () => void | Promise<unknown>;
  onClose: () => void;
  children?: ReactNode;
}

/** Small confirmation modal used for destructive or bulk actions. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onClose,
  children,
}: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={title}
      description={typeof description === 'string' ? description : undefined}
      size="sm"
      closeOnOverlayClick={!busy}
      footer={
        <div className="cluster cluster--end">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={confirm} loading={busy}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      {typeof description !== 'string' && description}
      {children}
    </Modal>
  );
}
