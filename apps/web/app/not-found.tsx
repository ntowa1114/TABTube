import { ErrorMessage } from '@/components/ErrorMessage';
import { ButtonLink } from '@/components/ui/Button';
import { copy } from '@/lib/copy';

export default function NotFound() {
  return (
    <ErrorMessage
      mark="404"
      title={copy.titles.notFound}
      description={copy.errors.notFoundDescription}
    >
      <ButtonLink href="/home/" variant="primary">
        {copy.errors.home}
      </ButtonLink>
    </ErrorMessage>
  );
}
