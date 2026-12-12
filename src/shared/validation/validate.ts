import type { Context } from 'hono';
import type { z } from 'zod';
import { AppError, badRequest, unprocessable } from '../errors/app-error.js';

export type InputLocation = 'params' | 'query' | 'body' | 'headers';

export interface ValidationIssue {
  location: InputLocation;
  path: string;
  message: string;
}

/**
 * Valide une entrée avec un schéma Zod ; lève une erreur VALIDATION_ERROR détaillée sinon.
 * Statut (cours, chapitre 2) : un CORPS JSON lisible mais invalide (type, format, valeur, champ interdit) ⇒ 422 ;
 * un paramètre d'URL, de requête ou un en-tête invalide ⇒ 400 (la requête elle-même est mal formée).
 * Un JSON illisible reste 400 INVALID_JSON (voir readJsonBody).
 */
export function validate<S extends z.ZodType>(schema: S, data: unknown, location: InputLocation): z.output<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const details: ValidationIssue[] = result.error.issues.map((issue) => ({
    location,
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }));
  if (location === 'body') throw unprocessable('VALIDATION_ERROR', 'La requête contient des données invalides.', details);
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
