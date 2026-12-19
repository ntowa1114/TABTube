import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { copy } from '@/lib/copy';

/** M-09 ショートカット一覧 */
export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const t = copy.shortcuts;
  return (
    <Dialog
      title={t.title}
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {copy.close}
        </Button>
      }
    >
      <table className="w-full text-left text-body">
        <thead className="sr-only">
          <tr>
            <th>{t.key}</th>
            <th>{t.action}</th>
          </tr>
        </thead>
        <tbody>
          {t.rows.map(([keys, action]) => (
            <tr key={action} className="border-b border-border">
              <td className="py-1.5 pr-4 whitespace-nowrap">
                {keys.map((key, i) => (
                  <span key={key}>
                    {i > 0 && <span className="mx-1 text-muted">／</span>}
                    <kbd className="rounded-[4px] border border-border bg-surface px-1.5 py-0.5 font-mono text-meta">
                      {key}
                    </kbd>
                  </span>
                ))}
              </td>
              <td className="py-1.5">{action}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-meta text-muted">{t.note}</p>
    </Dialog>
  );
}
