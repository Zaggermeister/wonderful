import * as Dialog from '@radix-ui/react-dialog';

export default function ConfirmDialog({ dialog, onClose }) {
  function confirm() {
    dialog.onConfirm();
    onClose();
  }

  return (
    <Dialog.Root open={Boolean(dialog)} onOpenChange={open => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="dlg-overlay" />
        {/* Radix handles Escape, focus trapping and returning focus. The body is free-form, so there's no Description. */}
        {dialog && (
          <Dialog.Content className="dlg" aria-describedby={undefined}>
            <Dialog.Title>{dialog.title}</Dialog.Title>
            {dialog.body}
            <div className="dlg-actions">
              <Dialog.Close asChild>
                <button className="btn">Cancel</button>
              </Dialog.Close>
              <button className={`btn ${dialog.danger ? 'danger' : 'primary'}`} onClick={confirm}>
                {dialog.confirmLabel}
              </button>
            </div>
          </Dialog.Content>
        )}
      </Dialog.Portal>
    </Dialog.Root>
  );
}
