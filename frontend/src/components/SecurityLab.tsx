import { useState } from 'react';
import { ApiError, api, base64UrlJson, decodeJwtPayload } from '../api';
import type { Account, Session } from '../types';
import { Card } from './ui';

interface Result {
  expected: string;
  got: string;
  ok: boolean;
  detail?: string;
}

/** Joue une requête et compare le statut obtenu à celui attendu. */
async function expectStatus(expected: number[], call: () => Promise<{ status: number }>): Promise<Result> {
  try {
    const res = await call();
    return { expected: expected.join(' ou '), got: String(res.status), ok: expected.includes(res.status) };
  } catch (e) {
    const got = e instanceof ApiError ? `${e.status} ${e.code}` : 'erreur réseau';
    return { expected: expected.join(' ou '), got, ok: e instanceof ApiError && expected.includes(e.status) };
  }
}

/**
 * « Labo sécurité » : rejoue depuis le navigateur les attaques du bloc 2 contre la VRAIE API.
 * Les jetons falsifiés sont fabriqués ici, à partir du jeton de session, sans jamais connaître la clé du serveur.
 */
export function SecurityLab({ session }: { session: Session }) {
  const [results, setResults] = useState<Record<string, Result>>({});
  // Un e-mail inconnu, différent à chaque ouverture du labo : on ne bloque pas un vrai compte.
  const [victim, setVictim] = useState(() => `victime-${crypto.randomUUID().slice(0, 8)}@exemple.fr`);
  const [foreignOrder, setForeignOrder] = useState('');
  const [running, setRunning] = useState<string | null>(null);
  const [header, , signature] = session.token.split('.') as [string, string, string];
  const asAdminPayload = base64UrlJson({ ...decodeJwtPayload(session.token), role: 'ADMIN' });

  const attacks: { id: string; title: string; explain: string; run: () => Promise<Result> }[] = [
    {
      id: 'no-token',
      title: 'Appeler l’API sans jeton',
      explain: 'GET /orders sans en-tête Authorization.',
      run: () => expectStatus([401], () => api('GET', '/orders', { token: null })),
    },
    {
      id: 'tampered',
      title: 'Se donner le rôle ADMIN dans son jeton',
      explain: 'Le contenu du jeton est modifié (role: ADMIN), la signature d’origine est gardée.',
      run: () => expectStatus([401], () => api('GET', '/admin/orders', { token: `${header}.${asAdminPayload}.${signature}` })),
    },
    {
      id: 'alg-none',
      title: 'Jeton non signé (alg: none)',
      explain: 'En-tête {"alg":"none"}, contenu ADMIN, signature vide.',
      run: () => expectStatus([401], () => api('GET', '/admin/orders', { token: `${base64UrlJson({ alg: 'none', typ: 'JWT' })}.${asAdminPayload}.` })),
    },
    {
      id: 'admin-route',
      title: 'Appeler la route admin avec son vrai jeton',
      explain: 'GET /admin/orders : 403 pour un client ou un livreur, 200 pour un admin.',
      run: () => expectStatus(session.account.role === 'ADMIN' ? [200] : [403], () => api('GET', '/admin/orders?limit=1')),
    },
    {
      id: 'idor',
      title: 'Lire la commande de quelqu’un d’autre',
      explain:
        'GET /orders/{id} : collez l’identifiant d’une commande d’un AUTRE compte (visible dans son « Détail ») ; vide = identifiant au hasard. Réponse attendue : 404, comme une commande inexistante.',
      run: () => expectStatus([404], () => api('GET', `/orders/${foreignOrder.trim() || crypto.randomUUID()}`)),
    },
    {
      id: 'role',
      title: 'Se donner un rôle en modifiant son profil',
      explain: 'PATCH /users/me avec { "role": "ADMIN" } : la requête passe, le rôle ne change pas.',
      run: async () => {
        try {
          const res = await api<Account>('PATCH', '/users/me', { body: { role: 'ADMIN', phone: session.account.phone } });
          const unchanged = res.data.role === session.account.role;
          return { expected: `rôle ${session.account.role} inchangé`, got: `200, rôle ${res.data.role}`, ok: unchanged };
        } catch (e) {
          return { expected: 'rôle inchangé', got: e instanceof ApiError ? `${e.status} ${e.code}` : 'erreur', ok: false };
        }
      },
    },
    {
      id: 'injection',
      title: 'Injection SQL dans la recherche',
      explain: "GET /restaurants?q=' OR '1'='1 : doit renvoyer 0 restaurant, pas toute la table.",
      run: async () => {
        const res = await api<{ pagination: { total: number } }>('GET', `/restaurants?q=${encodeURIComponent("' OR '1'='1")}`);
        return { expected: '0 résultat', got: `${res.data.pagination.total} résultat(s)`, ok: res.data.pagination.total === 0 };
      },
    },
    {
      id: 'brute',
      title: 'Force brute sur un compte',
      explain: '6 connexions ratées sur l’e-mail ci-dessous : 5 × 401 puis 429 (compte bloqué 15 min).',
      run: async () => {
        const statuses: number[] = [];
        for (let i = 0; i < 6; i++) {
          try {
            await api('POST', '/auth/login', { token: null, body: { email: victim, password: `essai-${i}-${crypto.randomUUID()}` } });
            statuses.push(200);
          } catch (e) {
            statuses.push(e instanceof ApiError ? e.status : 0);
          }
        }
        return { expected: '401 ×5 puis 429', got: statuses.join(', '), ok: statuses[5] === 429, detail: 'Les échecs sont journalisés côté serveur, sans le mot de passe tenté.' };
      },
    },
  ];

  async function runOne(id: string) {
    const attack = attacks.find((a) => a.id === id)!;
    setRunning(id);
    try {
      const result = await attack.run();
      setResults((r) => ({ ...r, [id]: result }));
    } finally {
      setRunning(null);
    }
  }

  async function runAll() {
    for (const attack of attacks) await runOne(attack.id);
  }

  return (
    <Card title="Labo sécurité — rejouer les attaques" actions={<button className="btn btn-primary" disabled={running !== null} onClick={() => void runAll()}>Tout lancer</button>}>
      <p className="muted">Chaque attaque part réellement vers l'API. Vert : l'API a refusé comme prévu.</p>
      <div className="lab">
        {attacks.map((a) => {
          const r = results[a.id];
          return (
            <article key={a.id} className={`lab-item ${r ? (r.ok ? 'lab-ok' : 'lab-ko') : ''}`}>
              <div>
                <h3>{a.title}</h3>
                <p className="small muted">{a.explain}</p>
                {a.id === 'idor' && (
                  <label className="small">
                    Identifiant de la commande d’un autre compte
                    <input value={foreignOrder} onChange={(e) => setForeignOrder(e.target.value)} placeholder="ex. 2a406df1-d02c-…" />
                  </label>
                )}
                {a.id === 'brute' && (
                  <label className="small">
                    E-mail visé (évitez les comptes de démo : ils seraient bloqués 15 min). Attention : chaque lancement compte
                    aussi 6 échecs pour votre adresse IP, bloquée à 20.
                    <input type="email" value={victim} onChange={(e) => setVictim(e.target.value)} />
                  </label>
                )}
                {r && (
                  <p className="small">
                    Attendu : <strong>{r.expected}</strong> — obtenu : <strong>{r.got}</strong>
                    {r.detail && <span className="muted"> · {r.detail}</span>}
                  </p>
                )}
              </div>
              <button className="btn btn-ghost" disabled={running !== null} onClick={() => void runOne(a.id)}>
                {running === a.id ? '…' : 'Lancer'}
              </button>
            </article>
          );
        })}
      </div>
    </Card>
  );
}
