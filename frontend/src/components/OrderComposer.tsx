import { useState, type FormEvent } from 'react';
import { api, euros } from '../api';
import type { Menu, Order, Pagination, Restaurant } from '../types';
import { Card, ErrorBox, useAction } from './ui';

/** Client : chercher un restaurant, composer un panier, commander. Le prix affiché vient de l'API, et c'est elle qui le recalcule. */
export function OrderComposer({ onOrdered }: { onOrdered: () => void }) {
  const [q, setQ] = useState('piz');
  const [results, setResults] = useState<Restaurant[] | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [promo, setPromo] = useState('');
  const [created, setCreated] = useState<Order | null>(null);
  const search = useAction();
  const order = useAction();

  async function onSearch(e: FormEvent) {
    e.preventDefault();
    const res = await search.run(() => api<{ data: Restaurant[]; pagination: Pagination }>('GET', `/restaurants?q=${encodeURIComponent(q)}&limit=20`));
    if (res) setResults(res.data.data);
  }

  async function openMenu(restaurantId: string) {
    const res = await search.run(() => api<Menu>('GET', `/restaurants/${restaurantId}/menu`));
    if (res) {
      setMenu(res.data);
      setCart({});
      setCreated(null);
    }
  }

  const setQty = (id: string, qty: number) => setCart((c) => ({ ...c, [id]: Math.max(0, Math.min(50, qty)) }));
  const lines = Object.entries(cart).filter(([, qty]) => qty > 0);
  const subtotal = lines.reduce((sum, [id, qty]) => sum + (menu?.items.find((i) => i.id === id)?.priceCents ?? 0) * qty, 0);

  async function submit() {
    if (!menu) return;
    const body = { items: lines.map(([menuItemId, quantity]) => ({ menuItemId, quantity })), ...(promo.trim() ? { promoCode: promo.trim() } : {}) };
    const res = await order.run(() => api<Order>('POST', `/restaurants/${menu.id}/orders`, { body }));
    if (res) {
      setCreated(res.data);
      setCart({});
      onOrdered();
    }
  }

  return (
    <div className="split">
      <Card title="Chercher un restaurant">
        <form onSubmit={onSearch} className="inline-form">
          <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={50} placeholder="pizza, sushi, burger…" aria-label="Recherche" />
          <button className="btn btn-primary" disabled={search.busy}>
            Chercher
          </button>
        </form>
        <ErrorBox error={search.error} />
        {results && results.length === 0 && <p className="muted">Aucun restaurant.</p>}
        <ul className="list">
          {results?.map((r) => (
            <li key={r.id}>
              <button className={`list-btn ${menu?.id === r.id ? 'active' : ''}`} onClick={() => void openMenu(r.id)}>
                <strong>{r.name}</strong>
                <span className="muted">
                  {r.city} · livraison {euros(r.deliveryFeeCents)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <Card title={menu ? `Carte — ${menu.name}` : 'Carte'}>
        {!menu && <p className="muted">Choisissez un restaurant.</p>}
        {menu && (
          <>
            <table className="table compact">
              <tbody>
                {menu.items.map((item) => (
                  <tr key={item.id} className={item.isAvailable ? '' : 'disabled'}>
                    <td>
                      {item.name}
                      {!item.isAvailable && <em className="muted"> — indisponible</em>}
                    </td>
                    <td className="num">{euros(item.priceCents)}</td>
                    <td className="qty">
                      <button className="btn btn-ghost btn-sm" onClick={() => setQty(item.id, (cart[item.id] ?? 0) - 1)} aria-label={`Retirer ${item.name}`}>
                        −
                      </button>
                      <span>{cart[item.id] ?? 0}</span>
                      <button className="btn btn-ghost btn-sm" onClick={() => setQty(item.id, (cart[item.id] ?? 0) + 1)} aria-label={`Ajouter ${item.name}`}>
                        +
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="inline-form">
              <input value={promo} onChange={(e) => setPromo(e.target.value)} maxLength={32} placeholder="Code promo (BIENVENUE10, MIAM5…)" aria-label="Code promo" />
            </div>
            <p>
              Sous-total estimé : <strong>{euros(subtotal)}</strong> + livraison {euros(menu.deliveryFeeCents)}
              <span className="muted small"> (le montant final est calculé par l'API)</span>
            </p>
            <button className="btn btn-primary" disabled={order.busy || lines.length === 0} onClick={() => void submit()}>
              Passer la commande
            </button>
            <ErrorBox error={order.error} />
            {created && (
              <div className="alert alert-success">
                Commande créée : {euros(created.totalCents)}
                {created.discountCents > 0 && ` (réduction ${euros(created.discountCents)})`}. Payez-la dans « Mes commandes ».
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
