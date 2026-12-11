// Affiche la règle d'accès de chaque route de /api/v1 (lue dans l'application elle-même, pas dans la doc).
import { createApp } from '../src/app.js';
import { listPolicies } from '../src/shared/auth/policy.js';

for (const { method, path, policy } of listPolicies(createApp())) {
  console.log(`${method.padEnd(6)} ${path.padEnd(42)} ${policy.public ? 'PUBLIQUE' : policy.roles!.join(', ')}`);
}
process.exit(0);
