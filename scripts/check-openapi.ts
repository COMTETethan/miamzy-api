// Vérifie que docs/openapi.yaml se parse et que toutes les références $ref internes existent.
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const spec = parse(readFileSync(new URL('../docs/openapi.yaml', import.meta.url), 'utf8')) as Record<string, unknown>;
const missing: string[] = [];
let refs = 0;

function resolve(ref: string): unknown {
  return ref.replace(/^#\//, '').split('/').reduce<unknown>((node, key) =>
    node && typeof node === 'object' ? (node as Record<string, unknown>)[key] : undefined, spec);
}

function walk(node: unknown): void {
  if (Array.isArray(node)) return node.forEach(walk);
  if (!node || typeof node !== 'object') return;
  for (const [key, value] of Object.entries(node)) {
    if (key === '$ref' && typeof value === 'string') {
      refs++;
      if (resolve(value) === undefined) missing.push(value);
    } else walk(value);
  }
}

walk(spec);
const paths = spec.paths as Record<string, Record<string, { responses: Record<string, unknown> }>>;
console.log(`OpenAPI ${String(spec.openapi)} — ${Object.keys(paths).length} chemins, ${refs} références`);
for (const [path, ops] of Object.entries(paths)) {
  for (const [method, op] of Object.entries(ops)) {
    console.log(`  ${method.toUpperCase().padEnd(5)} ${path}  → ${Object.keys(op.responses).join(', ')}`);
  }
}
if (missing.length) {
  console.error('Références introuvables :', missing);
  process.exit(1);
}
console.log('OK : toutes les références sont résolues.');
