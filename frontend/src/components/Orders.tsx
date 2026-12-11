import { useCallback, useEffect, useState } from 'react';
import { api, dateTime, euros } from '../api';
import type { Order, OrderSummary, Pagination, Role } from '../types';
import { Card, ErrorBox, Pager, StatusBadge, useAction } from './ui';

interface Props {
  role: Role;
  /** '/orders' (visibilité selon le rôle) ou '/admin/orders' (route admin). */
  source: '/orders' | '/admin/orders';
  title: string;
}

export function OrdersPanel({ role, source, title }: Props) {
  const [page, setPage] = useState(1);
  const [list, setList] = useState<{ data: OrderSummary[]; pagination: Pagination } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const { error, run } = useAction();

  const load = useCallback(
    () => run(async () => setList((await api<{ data: OrderSummary[]; pagination: Pagination }>('GET', `${source}?page=${page}&limit=10`)).data)),
    [source, page],
  );
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="split">
      <Card title={title} actions={<button className="btn btn-ghost" onClick={() => void load()}>Rafraîchir</button>}>
        <ErrorBox error={error} />
        {list && (
          <>
            <p className="muted">
              {list.pagination.total} commande(s) visible(s) avec ce compte.
            </p>
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Restaurant</th>
                  {role !== 'CLIENT' && <th>Client</th>}
                  <th>Total</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {list.data.map((o) => (
                  <tr key={o.id} className={selected === o.id ? 'selected' : ''} onClick={() => setSelected(o.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelected(o.id)}>
                    <td>{dateTime(o.createdAt)}</td>
                    <td>{o.restaurant.name}</td>
                    {role !== 'CLIENT' && <td>{o.user.displayName}</td>}
                    <td>{euros(o.totalCents)}</td>
                    <td>
                      <StatusBadge status={o.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pager page={page} totalPages={list.pagination.totalPages} onPage={setPage} />
          </>
        )}
      </Card>
      {selected ? <OrderDetail key={selected} orderId={selected} role={role} onChanged={() => void load()} /> : <Card title="Détail">Cliquez sur une commande.</Card>}
    </div>
  );
}

function OrderDetail({ orderId, role, onChanged }: { orderId: string; role: Role; onChanged: () => void }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [method, setMethod] = useState('CARD');
  const [lastKey, setLastKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  const load = useCallback(() => run(async () => setOrder((await api<Order>('GET', `/orders/${orderId}`)).data)), [orderId]);
  useEffect(() => {
    void load();
  }, [load]);

  async function pay(key: string) {
    const res = await run(() => api<{ id: string; amountCents: number }>('POST', `/orders/${orderId}/payments`, { body: { method }, headers: { 'Idempotency-Key': key } }));
    if (res) {
      setLastKey(key);
      const replayed = res.headers.get('idempotent-replayed') === 'true';
      setMessage(`Paiement ${res.data.id.slice(0, 8)}… de ${euros(res.data.amountCents)}${replayed ? ' — REJEU : même réponse, aucun nouveau paiement' : ''}`);
      await load();
      onChanged();
    }
  }

  async function setStatus(status: string) {
    const res = await run(() => api<Order>('PATCH', `/orders/${orderId}/status`, { body: { status } }));
    if (res) {
      setOrder(res.data);
      setMessage(`Statut changé : ${status}`);
      onChanged();
    }
  }

  return (
    <Card title="Détail de la commande">
      <ErrorBox error={error} />
      {message && <div className="alert alert-success">{message}</div>}
      {order && (
        <>
          <dl className="kv">
            <dt>Restaurant</dt>
            <dd>{order.restaurant.name}</dd>
            <dt>Client</dt>
            <dd>{order.user.displayName}</dd>
            <dt>Statut</dt>
            <dd>
              <StatusBadge status={order.status} />
            </dd>
            <dt>Créée le</dt>
            <dd>{dateTime(order.createdAt)}</dd>
          </dl>
          <table className="table compact">
            <tbody>
              {order.items.map((i) => (
                <tr key={i.id}>
                  <td>
                    {i.quantity} × {i.name}
                  </td>
                  <td className="num">{euros(i.lineTotalCents)}</td>
                </tr>
              ))}
              <tr>
                <td>Livraison</td>
                <td className="num">{euros(order.deliveryFeeCents)}</td>
              </tr>
              {order.discountCents > 0 && (
                <tr>
                  <td>Réduction ({order.promoCode})</td>
                  <td className="num">−{euros(order.discountCents)}</td>
                </tr>
              )}
              <tr className="total">
                <td>Total</td>
                <td className="num">{euros(order.totalCents)}</td>
              </tr>
            </tbody>
          </table>

          <div className="actions">
            {role === 'CLIENT' && order.status === 'PENDING' && (
              <>
                <select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Moyen de paiement">
                  <option value="CARD">Carte</option>
                  <option value="PAYPAL">PayPal</option>
                  <option value="MEAL_VOUCHER">Titre-restaurant</option>
                </select>
                <button className="btn btn-primary" disabled={busy} onClick={() => void pay(crypto.randomUUID())}>
                  Payer
                </button>
              </>
            )}
            {role === 'CLIENT' && lastKey && (
              <button className="btn btn-ghost" disabled={busy} onClick={() => void pay(lastKey)} title="Renvoie la même requête avec la même Idempotency-Key">
                Rejouer le même paiement
              </button>
            )}
            {role !== 'CLIENT' && order.status === 'PAID' && (
              <button className="btn btn-primary" disabled={busy} onClick={() => void setStatus('DELIVERED')}>
                Marquer livrée
              </button>
            )}
            {role === 'ADMIN' && order.status === 'PENDING' && (
              <button className="btn btn-danger" disabled={busy} onClick={() => void setStatus('CANCELLED')}>
                Annuler
              </button>
            )}
          </div>
          <p className="muted small">Identifiant : {order.id}</p>
        </>
      )}
    </Card>
  );
}
