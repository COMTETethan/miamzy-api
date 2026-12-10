import type { ContentfulStatusCode } from 'hono/utils/http-status';

/** Erreur métier/HTTP connue : code machine stable + message lisible + statut HTTP. */
export class AppError extends Error {
  constructor(
    public readonly status: ContentfulStatusCode,
    public readonly code: string,
    message: string,
    public readonly details: unknown = null,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const notFound = (code: string, message: string) => new AppError(404, code, message);
export const badRequest = (code: string, message: string, details: unknown = null) => new AppError(400, code, message, details);
export const conflict = (code: string, message: string, details: unknown = null) => new AppError(409, code, message, details);
export const unprocessable = (code: string, message: string, details: unknown = null) => new AppError(422, code, message, details);
