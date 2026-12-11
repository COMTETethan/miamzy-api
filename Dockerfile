FROM node:24-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts && npm rebuild argon2 esbuild @prisma/engines prisma @prisma/client
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
COPY docs ./docs
COPY scripts/db ./scripts/db
RUN npm run build
EXPOSE 3000
# Démarre l'API. Les migrations sont appliquées AVANT, par le service « migrate » (compte propriétaire) :
# l'API tourne avec un compte qui ne peut ni créer, ni modifier, ni supprimer de table.
CMD ["node", "dist/src/server.js"]
