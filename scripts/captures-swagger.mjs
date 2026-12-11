// Prend les captures d'écran des preuves en pilotant Swagger UI dans Brave (headless) via puppeteer-core.
// Les requêtes partent réellement de Swagger vers l'API ; les preuves qui ne passent pas par l'API
// (tables PostgreSQL, boucle de 200 requêtes, tests) sont des sorties réelles de commandes, affichées
// dans une page « terminal » puis capturées.
//
// Prérequis : API sur http://localhost:3000 lancée HORS Docker (`npm run dev`) pour que le rate
// limiting voie les vraies IP (navigateur = ::1, curl = 127.0.0.1), PostgreSQL + Redis (docker compose).
// Usage : node scripts/captures-swagger.mjs [filtre]   (ex. « 4. » pour ne refaire que l'étape 4)
import { execSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const API = 'http://localhost:3000';
const R = 'a0000000-0000-4000-8000-000000000001';
const U = 'b0000000-0000-4000-8000-000000000001';
const BROWSER = process.env.BROWSER ?? '/usr/bin/brave';
const FILTER = process.argv[2] ?? '';
const TMP = 'preuves/.tmp-captures';
// Mot de passe PostgreSQL lu dans .env (jamais écrit dans le dépôt).
process.loadEnvFile?.();
process.env.PGPASSWORD ??= process.env.POSTGRES_PASSWORD;
const PSQL = 'psql -h localhost -p 5440 -U miamzy miamzy';

const sh = (cmd) => execSync(cmd, { shell: '/bin/bash', encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const shAll = (cmd) => { try { return sh(`${cmd} 2>&1`); } catch (e) { return String(e.stdout ?? '') + String(e.stderr ?? ''); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = async (path, init = {}) => (await fetch(API + path, { ...init, headers: { 'Content-Type': 'application/json', ...init.headers } })).json();

const [ITEM1, ITEM2] = sh(`${PSQL} -Atc "SELECT id FROM menu_items WHERE restaurant_id='${R}' ORDER BY name LIMIT 2"`).trim().split('\n');
const newOrder = async () => (await api(`/api/v1/restaurants/${R}/orders`, { method: 'POST', body: JSON.stringify({ userId: U, items: [{ menuItemId: ITEM1, quantity: 2 }] }) })).id;

mkdirSync(TMP, { recursive: true });
const browser = await puppeteer.launch({ executablePath: BROWSER, headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 });

// ---------- Swagger ----------
const OPS = {
  listOrders: '#operations-Orders-listOrders',
  getOrder: '#operations-Orders-getOrder',
  createOrder: '#operations-Orders-createOrder',
  payOrder: '#operations-Payments-payOrder',
  getUserProfile: '#operations-Users-getUserProfile',
};

async function fill(selector, value) {
  await page.click(selector, { clickCount: 3 });
  await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control');
  await page.keyboard.press('Backspace');
  await page.type(selector, value);
}

/** Ouvre une opération dans Swagger, remplit les paramètres, exécute et capture le bloc. */
async function swagger(file, op, { params = {}, body, scroll = 'top', only = 'block', full = false } = {}) {
  const id = OPS[op];
  await page.goto(`${API}/docs`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.opblock', { timeout: 15_000 });
  // Masque la documentation statique des réponses sous la réponse réelle (capture plus lisible).
  await page.addStyleTag({ content: '.responses-inner > table.responses-table { display: none !important; }' });
  await page.click(`${id} .opblock-summary`);
  await page.waitForSelector(`${id} .try-out__btn`);
  await page.click(`${id} .try-out__btn`);
  for (const [name, value] of Object.entries(params)) await fill(`${id} tr[data-param-name="${name}"] input`, value);
  if (body !== undefined) await fill(`${id} textarea.body-param__text`, body);
  // Réponses courtes : corps affiché en entier (pas de zone défilante qui couperait les montants).
  if (full) await page.addStyleTag({ content: `${id} .live-responses-table pre { max-height: none !important; }` });
  await page.click(`${id} .execute`);
  await page.waitForSelector(`${id} .live-responses-table .response-col_status`);
  await sleep(400);
  if (scroll === 'bottom') {
    await page.$$eval(`${id} .live-responses-table pre`, (pres) => pres.forEach((p) => { p.scrollTop = p.scrollHeight; }));
  }
  const target = only === 'responses' ? `${id} .responses-wrapper` : id;
  await (await page.$(target)).screenshot({ path: file });
  console.log('  capture', file);
  return file;
}

// ---------- « Terminal » : sortie réelle d'une commande ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function terminal(file, title, commands) {
  const blocks = commands.map((cmd) => {
    const out = shAll(cmd).replace(/\x1b\[[0-9;]*m/g, '');
    return `<div class="cmd">$ ${esc(cmd)}</div><pre>${esc(out)}</pre>`;
  }).join('');
  await page.setViewport({ width: 1100, height: 400, deviceScaleFactor: 1 });
  await page.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{margin:0;background:#1e1e1e;color:#d4d4d4;font:14px/1.45 'DejaVu Sans Mono',monospace}
    .bar{background:#333;color:#ccc;padding:6px 12px;font:13px sans-serif}
    .wrap{padding:10px 14px}.cmd{color:#f0c674;font-weight:bold;white-space:pre-wrap;word-break:break-all}
    pre{margin:4px 0 14px;white-space:pre-wrap;word-break:break-word}</style></head>
    <body><div class="bar">Terminal — ${esc(title)}</div><div class="wrap">${blocks}</div></body></html>`);
  await page.screenshot({ path: file, fullPage: true });
  await page.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 });
  console.log('  capture', file);
  return file;
}

/** Assemble plusieurs captures côte à côte (ImageMagick). */
function sideBySide(out, files) {
  sh(`magick ${files.map((f) => `'${f}'`).join(' ')} -bordercolor white -border 10x0 -background white -gravity North +append '${out}'`);
  console.log('  montage', out);
}

const steps = [];
const step = (id, fn) => steps.push({ id, fn });

// ---------- Étape 0 : erreurs documentées dans le contrat (sans exécuter de requête) ----------
step('0.2', async () => {
  const id = OPS.payOrder;
  await page.goto(`${API}/docs`, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.opblock', { timeout: 15_000 });
  await page.click(`${id} .opblock-summary`);
  await page.waitForSelector(`${id} .responses-table`);
  await sleep(300);
  await (await page.$(id)).screenshot({ path: 'preuves/etape-0/capture-contrat-erreurs.png' });
  console.log('  capture preuves/etape-0/capture-contrat-erreurs.png');
});

// ---------- Étape 1 ----------
step('1.1', () => swagger('preuves/etape-1/capture-liste.png', 'listOrders', { scroll: 'bottom' }));
step('1.2', async () => {
  const id = sh(`${PSQL} -Atc "SELECT id FROM orders WHERE status='DELIVERED' ORDER BY created_at DESC LIMIT 1"`).trim();
  return swagger('preuves/etape-1/capture-detail.png', 'getOrder', { params: { orderId: id }, full: true });
});
step('1.3', () => swagger('preuves/etape-1/capture-creation.png', 'createOrder', {
  params: { restaurantId: R },
  body: JSON.stringify({ userId: U, items: [{ menuItemId: ITEM1, quantity: 2 }, { menuItemId: ITEM2, quantity: 1 }] }, null, 2), full: true,
}));
step('1.4', async () => swagger('preuves/etape-1/capture-paiement.png', 'payOrder', {
  params: { orderId: await newOrder(), 'Idempotency-Key': crypto.randomUUID() }, body: '{\n  "method": "CARD"\n}', full: true,
}));
step('1.5', () => swagger('preuves/etape-1/capture-profil.png', 'getUserProfile', { params: { userId: U } }));
step('1.6', () => terminal('preuves/etape-1/capture-base.png', 'données en base', [
  `${PSQL} -c "SELECT (SELECT count(*) FROM restaurants) AS restaurants, (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM orders) AS orders, (SELECT count(*) FROM order_items) AS order_items"`,
]));

// ---------- Étape 2 ----------
step('2.2', () => swagger('preuves/etape-2/capture-panier-vide.png', 'createOrder', { params: { restaurantId: R }, body: JSON.stringify({ userId: U, items: [] }, null, 2), only: 'responses' }));
step('2.3', () => swagger('preuves/etape-2/capture-json-illisible.png', 'createOrder', { params: { restaurantId: R }, body: '{ "userId": oops', only: 'responses' }));

// ---------- Étape 3 ----------
step('3.2', () => swagger('preuves/etape-3/capture-page-2.png', 'listOrders', { params: { page: '2' }, scroll: 'bottom' }));
step('3.3', () => terminal('preuves/etape-3/capture-explain.png', 'plan d’exécution PostgreSQL', [
  `${PSQL} -c "EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT id FROM orders ORDER BY created_at DESC, id DESC LIMIT 100 OFFSET 100"`,
]));

// ---------- Étape 4 ----------
let paidOrder; let paidKey;
step('4.1', async () => {
  paidOrder = await newOrder(); paidKey = crypto.randomUUID();
  const parts = [];
  for (const n of [1, 2, 3]) {
    parts.push(await swagger(`${TMP}/envoi-${n}.png`, 'payOrder', { params: { orderId: paidOrder, 'Idempotency-Key': paidKey }, body: '{\n  "method": "CARD"\n}', only: 'responses' }));
  }
  sideBySide('preuves/etape-4/capture-trois-envois.png', parts);
});
step('4.2', () => terminal('preuves/etape-4/capture-table-payments.png', 'table payments', [
  `${PSQL} -c "SELECT id, order_id, amount_cents, method, status, created_at FROM payments WHERE order_id = '${paidOrder}'"`,
  `${PSQL} -c "SELECT key, scope, response_status, expires_at FROM idempotency_keys WHERE key = '${paidKey}'"`,
]));
step('4.3', async () => swagger('preuves/etape-4/capture-nouvelle-cle.png', 'payOrder', {
  params: { orderId: await newOrder(), 'Idempotency-Key': crypto.randomUUID() }, body: '{\n  "method": "PAYPAL"\n}', only: 'responses',
}));
step('4.4', async () => {
  const o = await newOrder();
  return terminal('preuves/etape-4/capture-sans-cle.png', 'paiement sans Idempotency-Key (Swagger refuse d’envoyer un en-tête obligatoire vide : requête faite avec curl)', [
    `curl -s -i -X POST ${API}/api/v1/orders/${o}/payments -H 'Content-Type: application/json' -d '{"method":"CARD"}' | tr -d '\\r'`,
  ]);
});
step('4.5', () => swagger('preuves/etape-4/capture-cle-reutilisee.png', 'payOrder', {
  params: { orderId: paidOrder, 'Idempotency-Key': paidKey }, body: '{\n  "method": "PAYPAL"\n}', only: 'responses',
}));

// ---------- Étape 5 ----------
step('5.1', async () => {
  const a = await swagger(`${TMP}/profil.png`, 'getUserProfile', { params: { userId: U }, only: 'responses' });
  const b = await terminal(`${TMP}/colonnes.png`, 'colonnes de la table users', [`${PSQL} -c "\\d users"`]);
  sideBySide('preuves/etape-5/capture-profil-et-colonnes.png', [a, b]);
});
step('5.2', async () => swagger('preuves/etape-5/capture-commande-sans-user.png', 'getOrder', { params: { orderId: await newOrder() }, full: true }));

// ---------- Étape 6 (client A = curl 127.0.0.1, client B = navigateur ::1) ----------
step('6.1', () => {
  sh('docker compose exec -T redis redis-cli FLUSHDB');
  return terminal('preuves/etape-6/capture-boucle-200.png', 'client A (127.0.0.1) : boucle de 200 requêtes', [
    `for i in $(seq 200); do curl -s -o /dev/null -w '%{http_code}\\n' --interface 127.0.0.1 '${API}/api/v1/orders?limit=1'; done | sort | uniq -c`,
    `curl -s -i --interface 127.0.0.1 '${API}/api/v1/orders?limit=1' | tr -d '\\r'`,
  ]);
});
step('6.3', async () => {
  const a = await swagger(`${TMP}/client-b.png`, 'listOrders', { params: { limit: '1' }, only: 'responses' });
  const b = await terminal(`${TMP}/compteurs.png`, 'compteurs Redis (une clé par IP)', [
    "for k in $(docker compose exec -T redis redis-cli --scan --pattern 'ratelimit:*'); do echo \"$k → $(docker compose exec -T redis redis-cli GET $k) requêtes\"; done",
  ]);
  sideBySide('preuves/etape-6/capture-deuxieme-client.png', [a, b]);
});
step('6.2', async () => {
  sh(`for i in $(seq 100); do curl -s -o /dev/null -g 'http://[::1]:3000/api/v1/orders?limit=1'; done`);
  return swagger('preuves/etape-6/capture-429.png', 'listOrders', { params: { limit: '1' }, only: 'responses' });
});

// ---------- Étape 7 ----------
const promoBody = (code) => JSON.stringify({ userId: U, items: [{ menuItemId: ITEM1, quantity: 2 }, { menuItemId: ITEM2, quantity: 1 }], ...(code ? { promoCode: code } : {}) }, null, 2);
step('7.1', () => { sh('docker compose exec -T redis redis-cli FLUSHDB'); return swagger('preuves/etape-7/capture-sans-promo.png', 'createOrder', { params: { restaurantId: R }, body: promoBody(null), only: 'responses', full: true }); });
step('7.2', () => swagger('preuves/etape-7/capture-avec-promo.png', 'createOrder', { params: { restaurantId: R }, body: promoBody('BIENVENUE10'), only: 'responses', full: true }));
step('7.3', () => swagger('preuves/etape-7/capture-promo-invalide.png', 'createOrder', { params: { restaurantId: R }, body: promoBody('NOEL2025'), only: 'responses' }));

// ---------- Étape 8 ----------
step('8.1', () => terminal('preuves/etape-8/capture-tests-verts.png', 'npm test', ['npm test']));
step('8.2', () => terminal('preuves/etape-8/capture-test-rouge.png', 'sabotage contrôlé', ['scripts/sabotage.sh pagination']));

try {
  sh('docker compose exec -T redis redis-cli FLUSHDB');
  for (const { id, fn } of steps) {
    if (FILTER && !id.startsWith(FILTER)) continue;
    console.log(`[${id}]`);
    await fn();
  }
} finally {
  await browser.close();
  rmSync(TMP, { recursive: true, force: true });
}
