import { execSync } from 'node:child_process';

/** Applique les migrations sur la base de test isolée (miamzy_test) avant toute la suite. */
export default function setup() {
  execSync('npx prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL },
  });
}
