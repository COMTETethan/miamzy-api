import { z } from 'zod';

export const courierIdParamSchema = z.object({ courierId: z.uuid({ message: 'courierId doit être un UUID.' }) });

/** Corps de PUT /couriers/{courierId}/position. `strict` : un champ inconnu est refusé, pas ignoré. */
export const positionBodySchema = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(100_000).optional(),
});

export type PositionInput = z.infer<typeof positionBodySchema>;
