import { execSync } from 'node:child_process';

/** Applique les migrations sur la base de test isolée (miamzy_test) avant toute la suite. */
export default function setup() {
  execSync('npx prisma migrate deploy', {
    stdio: 'pipe',
    // Les migrations passent par directUrl : on la force AUSSI sur la base de test (sinon elle viendrait de .env = dev).
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL, DIRECT_DATABASE_URL: process.env.TEST_DATABASE_URL },
  });
}
