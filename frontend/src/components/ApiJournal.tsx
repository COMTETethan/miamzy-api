import { useSyncExternalStore } from 'react';
import { getJournal, subscribeJournal } from '../api';

/** Journal des appels : méthode, chemin, statut, code d'erreur, durée. Jamais de jeton ni de corps. */
export function ApiJournal() {
  const entries = useSyncExternalStore(subscribeJournal, getJournal);
  return (
    <aside className="journal" aria-label="Journal des appels à l'API">
      <h3>Journal des appels</h3>
      {entries.length === 0 && <p className="muted">Aucun appel pour l'instant.</p>}
      <ol>
        {entries.map((e) => (
          <li key={e.id} className={e.status < 300 ? 'ok' : e.status < 500 ? 'warn' : 'ko'}>
            <span className="j-status">{e.status}</span>
            <span className="j-method">{e.method}</span>
            <span className="j-path">{e.path}</span>
            <span className="j-meta">
              {e.code ?? ''} · {e.ms} ms · jeton : {e.auth}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
