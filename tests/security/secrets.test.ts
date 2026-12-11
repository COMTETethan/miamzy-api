import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../src/config/env.js';

/** Bloc 2, étape 9 : aucun secret dans le code, et l'API refuse une clé faible. */
const base = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db', REDIS_URL: 'redis://localhost:6379/0' };
const git = (args: string) => execSync(`git -c safe.directory='*' ${args}`, { encoding: 'utf8' });

describe('Attaque : deviner ou retrouver la clé de signature', () => {
  it('l’API refuse de démarrer sans JWT_SECRET, ou avec une clé courte, répétitive ou d’exemple', () => {
    expect(() => parseEnv({ ...base })).toThrow(/JWT_SECRET/);
    expect(() => parseEnv({ ...base, JWT_SECRET: 'trop-courte' })).toThrow(/32 caractères/);
    expect(() => parseEnv({ ...base, JWT_SECRET: 'a'.repeat(64) })).toThrow(/aléatoire/);
    expect(() => parseEnv({ ...base, JWT_SECRET: 'change-me-change-me-change-me-change-me!!' })).toThrow(/exemple/);
    expect(parseEnv({ ...base, JWT_SECRET: randomBytes(48).toString('base64') }).JWT_SECRET).toHaveLength(64);
  });

  it('le fichier .env est ignoré par Git et n’a jamais été versionné', () => {
    expect(git('check-ignore .env').trim()).toBe('.env');
    expect(git('log --all --format=%h -- .env').trim()).toBe('');
  });

  it('.env.example ne contient aucune valeur pour les secrets', () => {
    const example = readFileSync('.env.example', 'utf8');
    expect(example).toMatch(/^POSTGRES_PASSWORD=$/m);
    expect(example).toMatch(/^JWT_SECRET=$/m);
    expect(example).toMatch(/^APP_DB_PASSWORD=$/m);
    expect(example).not.toMatch(/change-me/);
  });

  it('docker-compose.yml n’a pas de valeur par défaut pour les secrets', () => {
    const compose = readFileSync('docker-compose.yml', 'utf8');
    expect(compose).not.toMatch(/(POSTGRES_PASSWORD|JWT_SECRET|APP_DB_PASSWORD):-/);
    expect(compose).toMatch(/POSTGRES_PASSWORD:\?/);
    expect(compose).toMatch(/JWT_SECRET:\?/);
  });

  // Sur un poste sans .env (CI), il n'y a pas de secret local à chercher.
  it.skipIf(!existsSync('.env'))('la clé et le mot de passe actuels ne sont nulle part dans l’historique Git', () => {
    const local = Object.fromEntries(
      readFileSync('.env', 'utf8')
        .split('\n')
        .filter((line) => /^(JWT_SECRET|POSTGRES_PASSWORD|APP_DB_PASSWORD)=./.test(line))
        .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
    );
    for (const [name, value] of Object.entries(local)) {
      expect(git(`log --all -p -S '${value}' --format=%h`).trim(), name).toBe('');
    }
  });
});

describe('Moindre privilège : le compte de l’API ne peut pas toucher à la structure de la base', () => {
  it('l’API (docker-compose) se connecte avec miamzy_app et ne reçoit jamais le mot de passe propriétaire', () => {
    const compose = readFileSync('docker-compose.yml', 'utf8');
    const api = compose.slice(compose.indexOf('\n  api:'));
    expect(api).toMatch(/DATABASE_URL: postgresql:\/\/miamzy_app:/);
    expect(api).not.toMatch(/POSTGRES_PASSWORD|DIRECT_DATABASE_URL/);
  });

  it('le script de droits n’accorde que SELECT, INSERT, UPDATE, DELETE (ni CREATE, ni TRUNCATE, ni propriété)', () => {
    const sql = readFileSync('scripts/db/app-role.sql', 'utf8').replace(/--.*$/gm, '');
    expect(sql).toMatch(/GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES/);
    expect(sql).toMatch(/REVOKE CREATE ON SCHEMA public FROM miamzy_app/);
    expect(sql).not.toMatch(/TRUNCATE|SUPERUSER(?!\s)|GRANT ALL|OWNER TO miamzy_app/);
  });
});
