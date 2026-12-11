import { useState, type ReactNode } from 'react';
import { ApiError } from '../api';
import { STATUS_LABEL, type OrderStatus } from '../types';

/** Affiche une erreur de l'API (code + message), jamais une pile technique. */
export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  if (error instanceof ApiError) {
    return (
      <div className="alert alert-error" role="alert">
        <strong>
          {error.status} {error.code}
        </strong>{' '}
        — {error.message}
        {error.headers.get('retry-after') && <span> (réessayer dans {error.headers.get('retry-after')} s)</span>}
      </div>
    );
  }
  return (
    <div className="alert alert-error" role="alert">
      Erreur réseau : l'API est-elle démarrée ?
    </div>
  );
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`badge badge-${status.toLowerCase()}`}>{STATUS_LABEL[status]}</span>;
}

export function Card({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="card">
      <header className="card-header">
        <h2>{title}</h2>
        {actions}
      </header>
      {children}
    </section>
  );
}

/** Petit utilitaire : exécute une action asynchrone en gérant « en cours » et l'erreur. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    setBusy(true);
    setError(null);
    try {
      return await action();
    } catch (e) {
      setError(e);
      return undefined;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run, setError };
}

export function Pager({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (page: number) => void }) {
  return (
    <div className="pager">
      <button className="btn btn-ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        ← Précédente
      </button>
      <span>
        Page {page} / {Math.max(totalPages, 1)}
      </span>
      <button className="btn btn-ghost" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
        Suivante →
      </button>
    </div>
  );
}
