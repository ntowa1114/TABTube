import { ButtonLink } from '@/components/ui/Button';
import { copy } from '@/lib/copy';

export default function NotFound() {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-title font-bold">{copy.titles.notFound}</h1>
      <ButtonLink href="/home/" variant="secondary">
        {copy.errors.home}
      </ButtonLink>
    </div>
  );
}
