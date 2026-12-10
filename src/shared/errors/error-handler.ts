import { Prisma } from '@prisma/client';
import type { Context, ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ZodError } from 'zod';
import { logger } from '../utils/logger.js';
import { AppError } from './app-error.js';
import { errorResponse } from './error-response.js';

/** Traduit les erreurs Prisma « attendues » en erreurs HTTP métier ; null si l'erreur n'est pas connue. */
function fromPrismaError(err: Prisma.PrismaClientKnownRequestError): AppError | null {
  switch (err.code) {
    case 'P2002': // violation d'une contrainte UNIQUE
      return new AppError(409, 'UNIQUE_CONSTRAINT_VIOLATION', 'Cette ressource existe déjà (contrainte d’unicité).', {
        target: err.meta?.target ?? null,
      });
    case 'P2003': // clé étrangère inexistante
      return new AppError(422, 'RELATED_RESOURCE_NOT_FOUND', 'Une ressource liée est introuvable.');
    case 'P2025': // enregistrement à modifier introuvable
      return new AppError(404, 'RESOURCE_NOT_FOUND', 'La ressource demandée est introuvable.');
    default:
      return null;
  }
}

function toAppError(err: unknown): AppError | null {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
    return new AppError(400, 'VALIDATION_ERROR', 'La requête contient des données invalides.', details);
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) return fromPrismaError(err);
  if (err instanceof HTTPException && err.status < 500) {
    const code = err.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'HTTP_ERROR';
    return new AppError(err.status as ContentfulStatusCode, code, err.message || 'Requête refusée.');
  }
  return null;
}

/**
 * Gestionnaire GLOBAL (app.onError) : toute exception levée dans un middleware ou une route
 * finit ici et sort au format uniforme. Les erreurs inconnues deviennent une 500 sans détail
 * technique (la pile est seulement journalisée côté serveur).
 */
export const handleError: ErrorHandler = (err: Error, c: Context) => {
  const appError = toAppError(err);
  if (appError) return errorResponse(c, appError.status, appError.code, appError.message, appError.details);

  logger.error('Erreur non gérée', { path: c.req.path, method: c.req.method, error: err.message, stack: err.stack });
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Une erreur interne est survenue.');
};

/** Toute route inconnue renvoie aussi le format uniforme (et pas la page texte par défaut). */
export const handleNotFound: NotFoundHandler = (c: Context) =>
  errorResponse(c, 404, 'ROUTE_NOT_FOUND', `La route ${c.req.method} ${c.req.path} n'existe pas.`);
