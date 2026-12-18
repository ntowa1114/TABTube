export function PageHeading({ title, description }: { title: string; description?: string }) {
  return (
    <div>
      <h1 className="text-title font-bold wrap-anywhere">{title}</h1>
      {description && <p className="mt-1 text-body text-muted">{description}</p>}
    </div>
  );
}
