import type { UserPrincipal as Principal } from '../../shared/auth/principal.js';
import { notFound } from '../../shared/errors/app-error.js';
import { couriersRepository, type PositionRow } from './couriers.repository.js';
import type { PositionInput } from './couriers.schema.js';

export interface CourierPositionDto {
  courierId: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  updatedAt: string;
}

/** Liste blanche : la réponse est construite champ par champ. */
function toDto(row: PositionRow): CourierPositionDto {
  return {
    courierId: row.courierId,
    latitude: row.latitude,
    longitude: row.longitude,
    accuracyMeters: row.accuracyMeters,
    updatedAt: row.updatedAt.toISOString(),
  };
}

const courierNotFound = () => notFound('COURIER_NOT_FOUND', 'Le livreur demandé est introuvable.');

/** Seul le livreur lui-même envoie SA position. La fiche d'un autre livreur : 404, comme une fiche inexistante. */
export async function updatePosition(principal: Principal, courierId: string, input: PositionInput): Promise<CourierPositionDto> {
  const courier = await couriersRepository.findOwner(courierId);
  if (!courier || courier.userId !== principal.userId) throw courierNotFound();
  return toDto(await couriersRepository.upsertPosition(courierId, input));
}

/**
 * Qui peut savoir où se trouve un livreur ? Lui-même, un admin, et le client dont il livre une commande
 * payée. Pour tous les autres, le livreur est « introuvable » (on ne suit pas une personne sans raison).
 */
export async function getPosition(principal: Principal, courierId: string): Promise<CourierPositionDto> {
  const courier = await couriersRepository.findOwner(courierId);
  if (!courier) throw courierNotFound();
  const allowed =
    principal.role === 'ADMIN' ||
    (courier.userId !== null && courier.userId === principal.userId) ||
    (courier.userId !== null && principal.role === 'CLIENT' && (await couriersRepository.isDeliveringTo(courier.userId, principal.userId)));
  if (!allowed) throw courierNotFound();
  const row = await couriersRepository.findPosition(courierId);
  if (!row) throw notFound('COURIER_POSITION_UNKNOWN', "Ce livreur n'a pas encore envoyé sa position.");
  return toDto(row);
}
