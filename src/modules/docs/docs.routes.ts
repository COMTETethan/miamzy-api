import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { swaggerUI } from '@hono/swagger-ui';
import { Hono } from 'hono';
import { parse } from 'yaml';

// Chemin relatif à la racine du projet (même résultat en dev via tsx et en prod via dist/).
const specPath = resolve(process.cwd(), 'docs/openapi.yaml');
const spec = parse(readFileSync(specPath, 'utf8')) as Record<string, unknown>;

/** Contrat OpenAPI (source unique : docs/openapi.yaml) + Swagger UI. */
export const docsRoutes = new Hono()
  .get('/openapi.json', (c) => c.json(spec))
  .get('/docs', swaggerUI({ url: '/openapi.json' }));
