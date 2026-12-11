/**
 * Crée (ou promeut) un administrateur. C'est le SEUL moyen d'obtenir le rôle ADMIN : aucune route de l'API
 * ne le permet. Il faut un accès à la base (donc au serveur), pas seulement un compte.
 *
 * Usage : ADMIN_PASSWORD='…' npm run admin:create -- admin@exemple.fr "Prénom" "Nom"
 * Le mot de passe passe par l'environnement (pas en argument : il finirait dans l'historique du shell et `ps`).
 */
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/modules/auth/password.js';

const [email, firstName = 'Admin', lastName = 'Miamzy'] = process.argv.slice(2);
const password = process.env.ADMIN_PASSWORD;
if (!email || !password || password.length < 12) {
  console.error('Usage : ADMIN_PASSWORD=<12 caractères min.> npm run admin:create -- <email> [prénom] [nom]');
  process.exit(1);
}

const prisma = new PrismaClient();
const passwordHash = await hashPassword(password);
const user = await prisma.user.upsert({
  where: { email: email.toLowerCase() },
  update: { role: 'ADMIN', passwordHash },
  create: { email: email.toLowerCase(), firstName, lastName, phone: '+33 0 00 00 00 00', passwordHash, role: 'ADMIN' },
  select: { id: true, email: true, role: true },
});
console.log('Administrateur prêt :', user);
await prisma.$disconnect();
