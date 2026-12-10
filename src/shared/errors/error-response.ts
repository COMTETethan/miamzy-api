import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export interface ErrorBody {
  error: { code: string; message: string; details: unknown; timestamp: string; path: string };
}

/** UNIQUE point de construction d'une réponse d'erreur : toutes les erreurs ont la même forme. */
export function errorResponse(
  c: Context,
  status: ContentfulStatusCode,
  code: string,
  message: string,
  details: unknown = null,
): Response {
  const body: ErrorBody = {
    error: { code, message, details, timestamp: new Date().toISOString(), path: c.req.path },
  };
  return c.json(body, status);
}
