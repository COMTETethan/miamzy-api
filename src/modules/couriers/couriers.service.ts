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

async function assertCourierExists(courierId: string) {
  if (!(await couriersRepository.exists(courierId))) throw notFound('COURIER_NOT_FOUND', 'Le livreur demandé est introuvable.');
}

export async function updatePosition(courierId: string, input: PositionInput): Promise<CourierPositionDto> {
  await assertCourierExists(courierId);
  return toDto(await couriersRepository.upsertPosition(courierId, input));
}

export async function getPosition(courierId: string): Promise<CourierPositionDto> {
  await assertCourierExists(courierId);
  const row = await couriersRepository.findPosition(courierId);
  if (!row) throw notFound('COURIER_POSITION_UNKNOWN', "Ce livreur n'a pas encore envoyé sa position.");
  return toDto(row);
}
