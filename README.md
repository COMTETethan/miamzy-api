# Miamzy API — TP Web Services (partie 2)

API REST de livraison de repas (TypeScript, Hono, PostgreSQL, Prisma).

```bash
cp .env.example .env
npm install
docker compose up -d postgres
npm run db:migrate && npm run db:seed
npm run dev        # http://localhost:3000/docs
```

Contrat : `docs/openapi.yaml`. Journal de décisions : `docs/journal-decisions.md`.
