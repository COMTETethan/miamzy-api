import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, api, dateTime, euros } from '../api';
import type { Pagination } from '../types';
import { Card, ErrorBox, useAction } from './ui';

interface PartnerToken {
  id: string;
  partnerName: string;
  restaurantId: string;
  scopes: string[];
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

interface RestaurantOrder {
  id: string;
  status: string;
  itemsCount: number;
  totalCents: number;
  createdAt: string;
}

const DEMO_RESTAURANT = 'a0000000-0000-4000-8000-000000000001';

/** Admin : émettre, lister, révoquer des jetons partenaires, et les ESSAYER (lecture 200, écriture 403). */
export function PartnerTokensPanel() {
  const [tokens, setTokens] = useState<PartnerToken[]>([]);
  const [partnerName, setPartnerName] = useState('StatResto');
  const [restaurantId, setRestaurantId] = useState(DEMO_RESTAURANT);
  const [ttlDays, setTtlDays] = useState(30);
  // Les jetons émis pendant cette session (en mémoire seulement : l'API ne les renvoie qu'une fois).
  const [issued, setIssued] = useState<Record<string, string>>({});
  const [trial, setTrial] = useState<{ name: string; lines: string[]; orders: RestaurantOrder[] } | null>(null);
  const { busy, error, run } = useAction();

  const load = useCallback(() => run(async () => setTokens((await api<{ data: PartnerToken[] }>('GET', '/admin/partner-tokens')).data.data)), []); // charge une fois
  useEffect(() => {
    void load();
  }, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    const res = await run(() => api<PartnerToken & { accessToken: string }>('POST', '/admin/partner-tokens', { body: { partnerName, restaurantId, ttlDays } }));
    if (res) {
      setIssued((m) => ({ ...m, [res.data.id]: res.data.accessToken }));
      await load();
    }
  }

  async function revoke(id: string) {
    if (await run(() => api('DELETE', `/admin/partner-tokens/${id}`))) await load();
  }

  /** Rejoue les trois appels de l'étape 10 avec le jeton partenaire (et non le jeton admin). */
  async function tryToken(token: PartnerToken) {
    const accessToken = issued[token.id];
    if (!accessToken) return;
    const lines: string[] = [];
    let orders: RestaurantOrder[] = [];
    const attempt = async (label: string, call: () => Promise<unknown>) => {
      try {
        await call();
        lines.push(`✔ ${label} : autorisé`);
      } catch (e) {
        lines.push(`⛔ ${label} : refusé — ${e instanceof ApiError ? `${e.status} ${e.code}` : 'erreur réseau'}`);
      }
    };
    await attempt('Lire les commandes de son restaurant', async () => {
      orders = (await api<{ data: RestaurantOrder[]; pagination: Pagination }>('GET', `/restaurants/${token.restaurantId}/orders?limit=5`, { token: accessToken })).data.data;
    });
    await attempt('Créer une commande', () => api('POST', `/restaurants/${token.restaurantId}/orders`, { token: accessToken, body: { items: [] } }));
    await attempt('Lister les commandes des clients', () => api('GET', '/orders', { token: accessToken }));
    const other = await api<{ data: { id: string }[] }>('GET', '/restaurants?q=e&limit=5');
    const otherId = other.data.data.find((r) => r.id !== token.restaurantId)?.id;
    if (otherId) await attempt("Lire les commandes d'un autre restaurant", () => api('GET', `/restaurants/${otherId}/orders`, { token: accessToken }));
    setTrial({ name: token.partnerName, lines, orders });
  }

  return (
    <div className="split">
      <Card title="Émettre un jeton partenaire">
        <form onSubmit={create} className="form">
          <label>
            Partenaire
            <input required minLength={2} maxLength={100} value={partnerName} onChange={(e) => setPartnerName(e.target.value)} />
          </label>
          <label>
            Restaurant (identifiant)
            <input required pattern="[0-9a-fA-F\-]{36}" value={restaurantId} onChange={(e) => setRestaurantId(e.target.value)} />
          </label>
          <label>
            Durée (jours, 90 max)
            <input type="number" min={1} max={90} value={ttlDays} onChange={(e) => setTtlDays(Number(e.target.value))} />
          </label>
          <button className="btn btn-primary" disabled={busy}>
            Émettre (lecture seule des commandes)
          </button>
        </form>
        <ErrorBox error={error} />
        {trial && (
          <div className="alert alert-info">
            <strong>Essai du jeton « {trial.name} » (seule la lecture de son restaurant doit passer)</strong>
            <ul>
              {trial.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            {trial.orders.length > 0 && (
              <p className="small">
                Exemple reçu : {trial.orders.map((o) => `${euros(o.totalCents)} (${o.status})`).join(', ')} — aucune donnée client.
              </p>
            )}
          </div>
        )}
      </Card>
      <Card title="Jetons émis" actions={<button className="btn btn-ghost" onClick={() => void load()}>Rafraîchir</button>}>
        <table className="table compact">
          <thead>
            <tr>
              <th>Partenaire</th>
              <th>Droit</th>
              <th>Expire</th>
              <th>État</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {tokens.map((t) => (
              <tr key={t.id}>
                <td>{t.partnerName}</td>
                <td>
                  <code>{t.scopes.join(', ')}</code>
                </td>
                <td>{dateTime(t.expiresAt)}</td>
                <td>{t.revokedAt ? <span className="badge badge-cancelled">Révoqué</span> : <span className="badge badge-paid">Actif</span>}</td>
                <td>
                  <div className="row-actions">
                  {issued[t.id] && (
                    <button className="btn btn-ghost btn-sm" onClick={() => void tryToken(t)}>
                      Essayer
                    </button>
                  )}
                  {!t.revokedAt && (
                    <button className="btn btn-danger btn-sm" onClick={() => void revoke(t.id)}>
                      Révoquer
                    </button>
                  )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">« Essayer » n'est possible que pour les jetons émis dans cette session : l'API ne montre un jeton qu'une fois.</p>
      </Card>
    </div>
  );
}
