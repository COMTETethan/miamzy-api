// Parcours de bout en bout du frontend (build de production, CSP stricte) dans Brave headless.
// Prérequis : API sur :3000 (seedée) et `npm run preview` dans frontend/ (port 4173).
// Usage : node scripts/frontend-smoke.mjs [dossier-captures]
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const URL = process.env.FRONT ?? 'http://localhost:4173';
const OUT = process.argv[2] ?? 'frontend/captures';
const PASSWORD = process.env.SEED_PASSWORD ?? 'Miamzy-Demo-2026';
mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({ executablePath: process.env.BROWSER ?? '/usr/bin/brave', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 950 });
const problems = [];
page.on('console', (m) => m.type() === 'error' && !/status of 4\d\d/.test(m.text()) && problems.push(m.text()));
page.on('pageerror', (e) => problems.push(String(e)));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clickText = async (text, selector = 'button') => {
  const handle = await page.waitForFunction(
    (sel, t) => [...document.querySelectorAll(sel)].find((el) => el.textContent?.trim().startsWith(t) && !el.disabled),
    { timeout: 10_000 }, selector, text);
  await handle.asElement().click();
};
const waitText = (text) =>
  page.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 15_000 }, text).catch(async (e) => {
    await page.screenshot({ path: `${OUT}/erreur.png` });
    throw new Error(`Texte « ${text} » introuvable (capture : ${OUT}/erreur.png)\n${(await page.evaluate(() => document.body.innerText)).slice(0, 1500)}`, { cause: e });
  });
const shot = (name) => page.screenshot({ path: `${OUT}/${name}.png` });
const step = (msg) => console.log(`✔ ${msg}`);

async function login(email) {
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await page.type('input[type=email]', email);
  await page.type('input[type=password]', PASSWORD);
  await clickText('Se connecter');
  await waitText('Déconnexion');
}

// ---------- Client ----------
await page.goto(URL, { waitUntil: 'networkidle0' });
await shot('01-connexion');
await login('client1@miamzy.fr');
step('client1 connecté');
await page.click('form.inline-form button');
await waitText('Pizzeria');
await page.click('.list-btn');
await waitText('Carte —');
await page.click('button[aria-label^="Ajouter"]');
await page.click('button[aria-label^="Ajouter"]');
await page.type('input[aria-label="Code promo"]', 'BIENVENUE10');
await clickText('Passer la commande');
await waitText('Commande créée');
await shot('02-client-commander');
step('commande créée avec code promo');
await clickText('Mes commandes');
await page.waitForSelector('tbody tr[tabindex]');
await page.click('tbody tr[tabindex]');
await clickText('Payer');
await waitText('Paiement');
await clickText('Rejouer le même paiement');
await waitText('REJEU');
await shot('03-client-paiement-rejeu');
step('paiement puis rejeu idempotent');
await clickText('Labo sécurité');
await clickText('Tout lancer');
await page.waitForFunction(() => document.querySelectorAll('.lab-ok, .lab-ko').length === 8, { timeout: 30_000 });
const ko = await page.$$eval('.lab-ko h3', (els) => els.map((e) => e.textContent));
await shot('04-client-labo-securite');
step(`labo sécurité : ${8 - ko.length}/8 attaques refusées comme prévu${ko.length ? ` — ÉCHEC : ${ko.join(', ')}` : ''}`);
await clickText('Mon profil');
await waitText('Modifier mon profil');
await shot('05-client-profil');
await clickText('Déconnexion');

// ---------- Livreur ----------
await login('livreur1@miamzy.fr');
step('livreur1 connecté');
await page.waitForSelector('tbody tr[tabindex]');
await shot('06-livreur-livraisons');
await clickText('Ma position');
await clickText('Envoyer', 'button.btn-primary');
await waitText('Reçue par le serveur');
await clickText('Envoyer 25 positions');
await waitText('Résultat');
const burst = await page.$eval('.alert-info', (e) => e.textContent);
await shot('07-livreur-position');
step(`position envoyée ; rafale : ${burst}`);
await clickText('Déconnexion');

// ---------- Admin ----------
await login('admin@miamzy.fr');
step('admin connecté');
await page.waitForSelector('tbody tr[tabindex]');
await shot('08-admin-commandes');
await clickText('Jetons partenaires');
await clickText('Émettre');
await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent === 'Essayer'));
await clickText('Essayer');
await waitText('Essai du jeton');
await shot('09-admin-jeton-partenaire');
const trial = await page.$eval('.alert-info', (e) => e.innerText);
step(`jeton partenaire essayé :\n${trial.split('\n').slice(1).map((l) => `    ${l}`).join('\n')}`);
await clickText('Révoquer');
await sleep(500);
await clickText('Essayer');
await page.waitForFunction(() => document.querySelector('.alert-info')?.textContent?.includes('TOKEN_REVOKED'), { timeout: 10_000 });
step('jeton révoqué ⇒ TOKEN_REVOKED');
await clickText('Déconnexion');

await browser.close();
if (problems.length) {
  console.error('Erreurs dans la console du navigateur (dont violations CSP) :\n' + problems.join('\n'));
  process.exit(1);
}
console.log('Aucune erreur dans la console du navigateur (CSP stricte respectée).');
