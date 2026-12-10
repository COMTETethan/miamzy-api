import type { Context } from 'hono';
import type { z } from 'zod';
import { AppError, badRequest } from '../errors/app-error.js';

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

/** Lit le corps JSON : 415 si ce n'est pas du JSON, 400 INVALID_JSON s'il est illisible. */
export async function readJsonBody(c: Context): Promise<unknown> {
  const contentType = c.req.header('content-type') ?? '';
  if (!/^application\/([\w.+-]*\+)?json\b/i.test(contentType)) {
    throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Le corps de la requête doit être envoyé en application/json.');
  }
  try {
    return await c.req.json();
  } catch {
    throw badRequest('INVALID_JSON', "Le corps de la requête n'est pas un JSON valide.");
  }
}
