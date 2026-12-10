import type { Context } from 'hono';
import type { z } from 'zod';
import { badRequest } from '../errors/app-error.js';

export type InputLocation = 'params' | 'query' | 'body' | 'headers';

export interface ValidationIssue {
  location: InputLocation;
  path: string;
  message: string;
}

/** Valide une entrée avec un schéma Zod ; lève une 400 VALIDATION_ERROR détaillée sinon. */
export function validate<S extends z.ZodType>(schema: S, data: unknown, location: InputLocation): z.output<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const details: ValidationIssue[] = result.error.issues.map((issue) => ({
    location,
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }));
  throw badRequest('VALIDATION_ERROR', 'La requête contient des données invalides.', details);
}

/** Lit le corps JSON de la requête. */
export function readJsonBody(c: Context): Promise<unknown> {
  return c.req.json();
}
