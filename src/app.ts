import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { docsRoutes } from './modules/docs/docs.routes.js';
import { ordersRoutes } from './modules/orders/orders.routes.js';
import { paymentsRoutes } from './modules/payments/payments.routes.js';
import { usersRoutes } from './modules/users/users.routes.js';
import { AppError } from './shared/errors/app-error.js';
import { handleError, handleNotFound } from './shared/errors/error-handler.js';

export function createApp() {
  const app = new Hono();

  app.get('/health', (c) => c.json({ status: 'ok' }));
  app.route('/', docsRoutes);

  const v1 = new Hono();
  // Corps limités à 100 Ko : un JSON géant est refusé (413) avant même d'être lu.
  v1.use(
    bodyLimit({
      maxSize: 100 * 1024,
      onError: () => {
        throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Le corps de la requête dépasse 100 Ko.');
      },
    }),
  );
  v1.route('/', ordersRoutes);
  v1.route('/', paymentsRoutes);
  v1.route('/', usersRoutes);
  app.route('/api/v1', v1);

  app.notFound(handleNotFound);
  app.onError(handleError);
  return app;
}
