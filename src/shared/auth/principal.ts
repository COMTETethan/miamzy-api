/** Qui fait la requête : établi UNIQUEMENT à partir d'un jeton dont la signature a été vérifiée. */
export type Role = 'CLIENT' | 'COURIER' | 'ADMIN';

export interface UserPrincipal {
  kind: 'user';
  userId: string;
  role: Role;
}

export type Principal = UserPrincipal;

declare module 'hono' {
  interface ContextVariableMap {
    principal: Principal;
  }
}
