import type { Context, ErrorHandler, NotFoundHandler } from 'hono';
import { logger } from '../utils/logger.js';
import { AppError } from './app-error.js';
import { errorResponse } from './error-response.js';

/** Gestionnaire GLOBAL : toute exception levée dans une route finit ici et sort au format uniforme. */
export const handleError: ErrorHandler = (err: Error, c: Context) => {
  if (err instanceof AppError) return errorResponse(c, err.status, err.code, err.message, err.details);

  logger.error('Erreur non gérée', { path: c.req.path, method: c.req.method, error: err.message, stack: err.stack });
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Une erreur interne est survenue.');
};

export const handleNotFound: NotFoundHandler = (c: Context) =>
  errorResponse(c, 404, 'ROUTE_NOT_FOUND', `La route ${c.req.method} ${c.req.path} n'existe pas.`);
