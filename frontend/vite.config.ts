import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Le frontend et l'API sont servis sous la MÊME origine : Vite relaie /api vers l'API (proxy).
 * Conséquences : aucun CORS à ouvrir côté API, et la CSP peut se limiter à 'self'.
 */
const API = process.env.MIAMZY_API ?? 'http://localhost:3000';

const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
  'Cross-Origin-Opener-Policy': 'same-origin',
};

// CSP stricte de la version construite : rien d'autre que nos propres fichiers, aucun script inline.
const strictCsp =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; " +
  "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
// En développement SEULEMENT : le rechargement à chaud de Vite injecte un script et des <style> inline, et utilise
// un WebSocket. La version construite (`npm run build` + `npm run preview`) garde la CSP stricte ci-dessus.
const devCsp = strictCsp
  .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
  .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
  .replace("connect-src 'self'", "connect-src 'self' ws:");

const proxy = { '/api': { target: API, changeOrigin: false } };

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true, proxy, headers: { ...securityHeaders, 'Content-Security-Policy': devCsp } },
  preview: { port: 4173, strictPort: true, proxy, headers: { ...securityHeaders, 'Content-Security-Policy': strictCsp } },
  build: { sourcemap: false },
});
