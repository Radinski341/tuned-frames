export function SectionHeader({ title, description }: { title: string; description?: string }) {
  return (
    <header className="page-title">
      <h1 className="display">{title}</h1>
      {description && <p className="muted">{description}</p>}
    </header>
  );
}
