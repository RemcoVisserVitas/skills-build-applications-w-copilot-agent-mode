import type { ReactNode } from 'react';

type Props = { title: string; description: string; loading?: boolean; children?: ReactNode };
export function CapabilityCard({ title, description, loading = false, children }: Props) {
  return (
    <section className="card h-100">
      <div className="card-body">
        <h2 className="h4">{title}</h2>
        <p>{description}</p>
        {loading ? <p role="status">Loading {title.toLowerCase()}...</p> : children}
      </div>
    </section>
  );
}
