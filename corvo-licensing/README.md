# Corvo Licensing System

Sistema completo de licenciamento para a extensão Corvo Lovable.

## 🚀 Stack

- **Backend**: Node.js + Express + TypeScript + Prisma + PostgreSQL
- **Frontend (Painel)**: Next.js 14 + TypeScript + Tailwind CSS
- **Banco**: PostgreSQL + Redis
- **Email**: Resend
- **Checkout**: Kirvano + Cakto (webhooks)

---

## 📁 Estrutura

```
corvo-licensing/
├── backend/           # API Node.js/Express
│   ├── src/
│   │   ├── config/    # env, db, redis
│   │   ├── middleware/ # auth, rate-limit, validation, errors
│   │   ├── modules/   # auth, licenses, plans, webhooks, emails, users
│   │   ├── utils/     # crypto, jwt, asyncHandler
│   │   └── index.ts   # entry point
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── seed.ts
│   ├── Dockerfile
│   └── package.json
├── panel/             # Painel do usuário (Next.js)
│   ├── src/
│   │   ├── app/       # App Router (login, register, dashboard, etc)
│   │   ├── components/ # ui, forms, layout, charts
│   │   ├── hooks/     # useAuth
│   │   ├── lib/       # api client
│   │   ├── types/     # types
│   │   └── styles/    # globals.css
│   ├── Dockerfile
│   └── package.json
├── extension/         # Extensão Chrome (já pronta)
├── docker-compose.yml
└── README.md
```

---

## 🛠️ Como rodar localmente

### Pré-requisitos
- Docker + Docker Compose
- Node.js 20+ (para dev sem Docker)
- pnpm ou npm

### 1. Clone e configure

```bash
git clone <repo>
cd corvo-licensing

# Configure variáveis
cp backend/.env.example backend/.env
# Edite backend/.env com suas chaves
```

### 2. Suba com Docker Compose

```bash
docker-compose up -d
```

Serviços:
- **Backend API**: http://localhost:3000
- **Painel do Usuário**: http://localhost:3001
- **PostgreSQL**: localhost:5432
- **Redis**: localhost:6379

### 3. Rode as migrations e seed

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev
npm run db:seed
```

### 4. Teste

- Acesse http://localhost:3001
- Registre-se ou use: `admin@corvo.com` / `admin123`
- Crie licenças de teste via API ou painel admin

---

## 🔑 Variáveis de Ambiente (backend/.env)

```env
# Database
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/corvo_licensing?schema=public"

# Redis
REDIS_URL="redis://localhost:6379"

# JWT
JWT_SECRET="your-super-secret-jwt-key-change-in-production-min-32-chars"
JWT_ACCESS_EXPIRY="15m"
JWT_REFRESH_EXPIRY="7d"

# App
NODE_ENV=development
PORT=3000
APP_URL="http://localhost:3001"
API_URL="http://localhost:3000"
FRONTEND_URL="http://localhost:3001"

# Resend (Email)
RESEND_API_KEY="re_xxxxxxxxxxxx"
EMAIL_FROM="Corvo Licensing <licensing@seudominio.com>"

# Kirvano
KIRVANO_WEBHOOK_SECRET="sua-chave-webhook-kirvano"
KIRVANO_API_KEY="sua-api-key-kirvano"
KIRVANO_PLAN_MAP='{"prod_weekly":"weekly","prod_monthly":"monthly"}'

# Cakto
CAKTO_WEBHOOK_SECRET="sua-chave-webhook-cakto"
CAKTO_API_KEY="sua-api-key-cakto"
CAKTO_PLAN_MAP='{"12345":"weekly","12346":"monthly"}'

# License
LICENSE_KEY_PREFIX="CRV"
LICENSE_KEY_LENGTH=16

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Logging
LOG_LEVEL=debug
```

---

## 🔌 Endpoints Principais

### Auth
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/auth/register` | Registrar usuário |
| POST | `/api/auth/login` | Login (seta cookies HttpOnly) |
| POST | `/api/auth/refresh` | Renovar access token |
| POST | `/api/auth/logout` | Logout (revoga refresh) |
| GET | `/api/auth/me` | Usuário logado |
| POST | `/api/auth/change-password` | Trocar senha |
| POST | `/api/auth/forgot-password` | Solicitar reset |
| POST | `/api/auth/reset-password` | Confirmar reset |

### Licenças
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/licenses/validate` | Validar chave (extensão usa) |
| GET | `/api/licenses/my-licenses` | Licenças do usuário |
| GET | `/api/licenses/:key` | Detalhes (admin) |
| POST | `/api/licenses/create` | Criar licença (admin) |
| DELETE | `/api/licenses/:key/revoke` | Revogar (admin) |
| POST | `/api/licenses/:key/extend` | Estender dias (admin) |
| GET | `/api/licenses` | Listar todas (admin) |

### Planos
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/plans` | Planos ativos (público) |
| GET | `/api/plans/all` | Todos (admin) |
| POST | `/api/plans` | Criar (admin) |
| PUT | `/api/plans/:id` | Atualizar (admin) |
| DELETE | `/api/plans/:id` | Deletar (admin) |

### Webhooks
| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/webhooks/kirvano` | Webhook Kirvano |
| POST | `/api/webhooks/cakto` | Webhook Cakto |
| GET | `/api/webhooks/logs` | Logs (admin) |

---

## 📦 Extensão - Como funciona

A extensão valida a licença chamando:
```
POST /api/licenses/validate
{
  "licenseKey": "CRV-ABCD-EFGH-IJKL",
  "deviceId": "sha256-do-fingerprint"
}
```

Se válida, retorna:
```json
{
  "ok": true,
  "license": {
    "key": "CRV-ABCD-EFGH-IJKL",
    "plan": { "slug": "monthly", "name": "Mensal", "features": {...} },
    "expiresAt": "2026-08-09T10:30:00.000Z",
    "status": "ACTIVE"
  }
}
```

---

## 🧪 Testes

```bash
cd backend
npm test           # unit tests
npm run test:watch # watch mode
```

---

## 🚀 Deploy Produção

### Railway / Render / Fly.io (Backend)
1. Conecte repositório
2. Configure variáveis de ambiente
3. Adicione PostgreSQL + Redis managed
3. Deploy

### Vercel (Painel Next.js)
1. Conecte repositório
2. Configure `NEXT_PUBLIC_API_URL` = URL do backend
3. Deploy

### Domínios sugeridos
- `api.seudominio.com` → Backend
- `painel.seudominio.com` → Frontend

---

## 🔧 Comandos Úteis

```bash
# Backend
cd backend
npm run dev              # dev com hot reload
npm run build            # build TypeScript
npm run start            # produção
npx prisma studio        # GUI banco
npx prisma migrate dev   # nova migration
npx prisma db push       # push schema sem migration

# Panel
cd panel
npm run dev              # dev
npm run build            # build
npm run start            # produção
npm run lint             # lint

# Docker
docker-compose up -d     # subir tudo
docker-compose logs -f backend  # logs backend
docker-compose down      # parar
docker-compose down -v   # parar + remover volumes
```

---

## 📝 Checklist Pré-Lançamento

- [ ] JWT_SECRET forte (32+ chars)
- [ ] RESEND_API_KEY configurado
- [ ] Webhook secrets Kirvano/Cakto configurados
- [ ] KIRVANO_PLAN_MAP / CAKTO_PLAN_MAP mapeados
- [ ] Rate limiting ajustado
- [ ] HTTPS configurado (cookies secure)
- [ ] CORS apenas domínio do painel
- [ ] Backup automático PostgreSQL
- [ ] Monitoramento Sentry + UptimeRobot
- [ ] Documentação webhook para clientes

---

## 📄 Licença

MIT License - veja LICENSE para detalhes.