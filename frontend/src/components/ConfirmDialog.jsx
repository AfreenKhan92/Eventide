import { Icon } from './Icons';
import { Modal } from './Modal';

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  loading = false,
  destructive = true,
}) {
  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onClose}
      title={title}
      size="sm"
      closeOnBackdrop={!loading}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={loading}>
            Keep it
          </button>
          <button
            type="button"
            className={destructive ? 'btn-danger' : 'btn-primary'}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <Icon name={destructive ? 'trash' : 'check'} className="h-4 w-4" />
            )}
            {loading ? 'Working…' : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="flex items-start gap-4">
        <span
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${
            destructive ? 'bg-coral-400/10 text-coral-300' : 'bg-lime-400/10 text-lime-300'
          }`}
        >
          <Icon name={destructive ? 'alert' : 'check'} className="h-6 w-6" />
        </span>
        <p className="pt-1 text-sm leading-6 text-mist-300">{description}</p>
      </div>
    </Modal>
  );
}
