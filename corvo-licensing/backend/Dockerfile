# ==========================================
# MULTI-STAGE DOCKERFILE FOR NODE.JS BACKEND
# ==========================================
# Stage 1: Dependencies (cached layer)
# ==========================================
FROM node:20-alpine AS deps

WORKDIR /app

# Install dependencies only (better cache)
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

# ==========================================
# Stage 2: Generate Prisma Client
# ==========================================
FROM node:20-alpine AS prisma

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json* ./
COPY prisma ./prisma/

RUN npx prisma generate

# ==========================================
# Stage 3: Build TypeScript
# ==========================================
FROM node:20-alpine AS builder

WORKDIR /app

COPY --from=prisma /app/node_modules ./node_modules
COPY --from=prisma /app/prisma ./prisma
COPY package.json package-lock.json* ./
COPY tsconfig.json ./
COPY src ./src

# Install devDependencies (including typescript) for build
RUN npm ci --include=dev

RUN npm run build

# ==========================================
# Stage 4: Production Runtime
# ==========================================
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Create non-root user
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy production dependencies
COPY --from=deps /app/node_modules ./node_modules

# Copy Prisma client
COPY --from=prisma /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=prisma /app/prisma ./prisma

# Copy built application
COPY --from=builder --chown=nextjs:nodejs /app/dist ./dist

# Copy package.json for version info
COPY --chown=nextjs:nodejs package.json ./

# Create directory for uploads/logs if needed
RUN mkdir -p /app/uploads /app/logs && chown -R nextjs:nodejs /app/uploads /app/logs

USER nextjs

EXPOSE 3000

ENV PORT=3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

CMD ["node", "dist/index.js"]