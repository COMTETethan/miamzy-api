import { FIXTURE } from './db.js';
import { call } from './http.js';

/** Crée une commande PENDING via l'API (1 burger + 2 frites) et renvoie son identifiant. */
export async function createPendingOrder(userId = FIXTURE.userId): Promise<string> {
  const res = await call(`/api/v1/restaurants/${FIXTURE.restaurantId}/orders`, {
    method: 'POST',
    as: { id: userId, role: 'CLIENT' },
    body: { userId, items: [{ menuItemId: FIXTURE.burgerId, quantity: 1 }, { menuItemId: FIXTURE.friesId, quantity: 2 }] },
  });
  if (res.status !== 201) throw new Error(`création de commande impossible : ${res.status}`);
  return res.body.id as string;
}
