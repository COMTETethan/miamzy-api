import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { authRoutes } from './modules/auth/auth.routes.js';
import { courierReadRoutes, courierWriteRoutes } from './modules/couriers/couriers.routes.js';
import { docsRoutes } from './modules/docs/docs.routes.js';
import { adminOrdersRoutes, ordersRoutes } from './modules/orders/orders.routes.js';
import { partnersRoutes } from './modules/partners/partners.routes.js';
import { paymentsRoutes } from './modules/payments/payments.routes.js';
import { restaurantsRoutes } from './modules/restaurants/restaurants.routes.js';
import { usersRoutes } from './modules/users/users.routes.js';
import { assertEveryRouteHasPolicy } from './shared/auth/policy.js';
import { requireAuth } from './shared/auth/require-auth.js';
import { AppError } from './shared/errors/app-error.js';
import { handleError, handleNotFound } from './shared/errors/error-handler.js';
import { rateLimit, type RateLimitOptions } from './shared/middleware/rate-limit.js';
import { redis } from './shared/redis.js';
import { env } from './config/env.js';

export interface AppOptions {
  rateLimit?: Partial<RateLimitOptions>;
  /** Limiteur par livreur de l'envoi de position (étape 9). */
  courierRateLimit?: Partial<RateLimitOptions>;
  /** Filet par IP, très large, de l'envoi de position (étape 9). */
  courierIpRateLimit?: Partial<RateLimitOptions>;
}

const bodyLimit100k = () =>
  bodyLimit({
    maxSize: 100 * 1024,
    onError: () => {
      throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Le corps de la requête dépasse 100 Ko.');
    },
  });

export function createApp(options: AppOptions = {}) {
  const app = new Hono();
  // En-têtes de sécurité sur toutes les réponses (nosniff, X-Frame-Options, Referrer-Policy…).
  app.use(secureHeaders());

  app.get('/health', (c) => c.json({ status: 'ok' }));
  app.route('/', docsRoutes);

  const v1 = new Hono();

  // Étape 9 — envoi de position des livreurs. Monté AVANT le limiteur général par IP : cette route a ses
  // propres compteurs (un par livreur). Un livreur qui envoie 50 positions/s reçoit des 429 sans entamer le
  // quota des autres, ni celui de l'IP qu'il partage éventuellement avec eux.
  v1.route(
    '/',
    courierWriteRoutes(
      // 0) Bloc 2 : authentification D'ABORD (vérification HMAC, aucune requête SQL). La limite par livreur peut
      //    alors compter sur l'identité VÉRIFIÉE du jeton et non sur l'URL : un tiers ne peut plus épuiser le
      //    quota d'un autre livreur en appelant son URL.
      requireAuth,
      // 1) Limite PAR LIVREUR (compte du jeton).
      rateLimit({
        redis,
        max: env.COURIER_RATE_LIMIT_MAX,
        windowSeconds: env.COURIER_RATE_LIMIT_WINDOW_SECONDS,
        trustProxy: env.TRUST_PROXY,
        keyPrefix: 'ratelimit:courier',
        identify: (c) => {
          const principal = c.get('principal');
          return principal.kind === 'user' ? `user:${principal.userId}` : `partner:${principal.tokenId}`;
        },
        ...options.courierRateLimit,
      }),
      // 2) Filet par IP, très large : empêche de balayer des milliers d'identifiants depuis une seule machine.
      //    Placé APRÈS la limite par livreur : un livreur déjà refusé ne consomme pas le quota de l'IP.
      rateLimit({
        redis,
        max: env.COURIER_IP_RATE_LIMIT_MAX,
        windowSeconds: env.COURIER_RATE_LIMIT_WINDOW_SECONDS,
        trustProxy: env.TRUST_PROXY,
        keyPrefix: 'ratelimit:courier-ip',
        exposeHeaders: false, // les en-têtes RateLimit-* décrivent la limite PAR LIVREUR, la seule qui compte pour lui
        ...options.courierIpRateLimit,
      }),
      bodyLimit100k(),
    ),
  );

  // 1er middleware du reste de l'API : le rate limiting passe AVANT la lecture du corps, les routes et PostgreSQL.
  v1.use(
    rateLimit({
      redis,
      max: env.RATE_LIMIT_MAX,
      windowSeconds: env.RATE_LIMIT_WINDOW_SECONDS,
      trustProxy: env.TRUST_PROXY,
      ...options.rateLimit,
    }),
  );
  // Corps limités à 100 Ko : un JSON géant est refusé (413) avant même d'être lu.
  v1.use(bodyLimit100k());
  // Routes PUBLIQUES (inscription, connexion) : montées AVANT l'authentification.
  v1.route('/', authRoutes);
  // Tout ce qui suit exige un jeton valide (refus par défaut, y compris pour une route inconnue).
  v1.use(requireAuth);
  v1.route('/', courierReadRoutes);
  v1.route('/', ordersRoutes);
  v1.route('/', paymentsRoutes);
  v1.route('/', usersRoutes);
  v1.route('/', restaurantsRoutes);
  v1.route('/', adminOrdersRoutes);
  v1.route('/', partnersRoutes);
  app.route('/api/v1', v1);
  // Refus par défaut : l'API ne démarre pas si une route n'a pas de règle d'accès.
  assertEveryRouteHasPolicy(app);

  app.notFound(handleNotFound);
  app.onError(handleError);
  return app;
}
