import { copy } from '@/lib/copy';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { InlineError } from './States';

interface ConfirmDialogProps {
  title: string;
  body: string;
  submit: string;
  loading: boolean;
  error?: string;
  onConfirm: () => void;
  onClose: () => void;
}

/** 取り消せない削除の前に出す確認 */
export function ConfirmDialog({
  title,
  body,
  submit,
  loading,
  error,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Dialog
      title={title}
      width="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {copy.cancel}
          </Button>
          <Button variant="danger" loading={loading} onClick={onConfirm}>
            {submit}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-body wrap-anywhere">{body}</p>
        {error && <InlineError message={error} />}
      </div>
    </Dialog>
  );
}
