# FlowForge — Production Automation Engine

A full-stack, multi-tenant workflow automation engine — like n8n + Zapier — built from scratch.

## Stack

| Layer | Technology |
|-------|-----------|
| API | Node.js + TypeScript + Express |
| Queue | BullMQ + Redis (backpressure, retry, rate limiting) |
| Database | PostgreSQL + Prisma ORM |
| Sandbox | vm2 (safe code node execution) |
| Frontend | React + Vite + React Flow |
| Connectors | 30+ real API integrations |

## Quick Start

```bash
# 1. Clone and install
npm install
cd frontend && npm install && cd ..

# 2. Copy env
cp .env.example .env
# Edit CREDENTIAL_ENCRYPTION_KEY and API_SECRET

# 3. One-command setup (starts Docker, migrates, seeds)
make setup

# 4. Start everything
make dev
```

Open **http://localhost:5173** for the UI, **http://localhost:3000** for the API.

**Demo API keys (from seed):**
- `ff_demo_acme_key_1234` — Acme Corp (20 concurrent, 100 workflows)
- `ff_demo_startup_key_5678` — Startup XYZ (5 concurrent, 20 workflows)

---

## Architecture

```
Browser (React + React Flow)
        │
        ▼
Express API  ←── X-Api-Key header (tenant auth)
  /api/v1/workflows    CRUD + versioning
  /api/v1/executions   trigger + monitor
  /api/v1/credentials  AES-256 vault
  /api/v1/workspaces   folder organiser
  /api/v1/variables    env vars
  /webhook/:t/:path    inbound webhooks
        │
        ▼
BullMQ Queue (per-tenant, Redis-backed)
  • Backpressure: 429 when depth > 1000
  • Concurrency: N workers per tenant
  • Retry: exponential backoff × 3
  • Dead letter: keep last 200 failed
        │
        ▼
Worker Pool (BullMQ Workers)
  • One worker per tenant, auto-scaled
  • Cron scheduler (node-cron)
  • Per-node: retry, continueOnFail
        │
        ▼
WorkflowExecutor (BFS graph walk)
  • Trigger → nodes → branches
  • Loop fan-out
  • $vars shared across execution
  • Credential injection per node
        │
        ▼
NodeExecutors
  Core: trigger, http_request, transform (JSONata),
        condition, delay, code (vm2), loop,
        set/get_variable, merge, error_handler, note
  Connectors: 30+ (see below)
        │
        ▼
PostgreSQL (via Prisma)
  Tenant, Workspace, Workflow, WorkflowVersion,
  Credential, Variable, Execution, StepLog, AuditLog
```

## Connectors (30+)

| Category | Services |
|----------|---------|
| Communication | Slack, Discord, Gmail, SendGrid, Twilio, Telegram |
| Productivity | Notion, Airtable, Google Sheets, Jira, Linear, Trello, Asana |
| Developer | GitHub, GitLab |
| AI & ML | OpenAI (GPT-4o, DALL-E, Embeddings), Anthropic Claude |
| Database | PostgreSQL, MySQL, MongoDB, Redis, Supabase, Elasticsearch |
| Storage | AWS S3 |
| Finance | Stripe |
| CRM | HubSpot, Salesforce, Shopify |
| Social | X (Twitter), RSS Feed, Typeform, Calendly |

## API Reference

### Authentication
All API calls require `X-Api-Key: <your-key>` header.

### Workflows
```
GET    /api/v1/workflows              List (search, filter, sort)
POST   /api/v1/workflows              Create
GET    /api/v1/workflows/:id          Get with definition
PUT    /api/v1/workflows/:id          Update
DELETE /api/v1/workflows/:id          Delete

POST   /api/v1/workflows/:id/versions        Save version snapshot
GET    /api/v1/workflows/:id/versions        List versions
POST   /api/v1/workflows/:id/versions/:v/restore  Restore version
```

### Executions
```
POST   /api/v1/executions/workflows/:id/run  Trigger workflow
GET    /api/v1/executions                    List (status filter, pagination)
GET    /api/v1/executions/:id               Get with step logs
POST   /api/v1/executions/:id/cancel        Cancel
GET    /api/v1/executions/:id/stream        SSE live updates
GET    /api/v1/executions/queue/stats       Queue depth + backpressure
```

### Credentials
```
GET    /api/v1/credentials           List (no sensitive data)
POST   /api/v1/credentials           Create (AES-256 encrypted)
PUT    /api/v1/credentials/:id       Update
DELETE /api/v1/credentials/:id       Delete
POST   /api/v1/credentials/:id/test  Test decryption
```

### Workspaces
```
GET    /api/v1/workspaces                         List
POST   /api/v1/workspaces                         Create
PUT    /api/v1/workspaces/:id                     Update
DELETE /api/v1/workspaces/:id                     Delete
GET    /api/v1/workspaces/:id/workflows           List workflows in workspace
POST   /api/v1/workspaces/:id/workflows/:wfId     Add workflow
DELETE /api/v1/workspaces/:id/workflows/:wfId     Remove workflow
```

### Variables
```
GET    /api/v1/variables             List (secrets masked)
POST   /api/v1/variables             Create
PUT    /api/v1/variables/:id         Update
DELETE /api/v1/variables/:id         Delete
```

### Webhooks (no auth)
```
POST   /webhook/:tenantSlug/:path    Inbound webhook trigger
```

## Workflow Definition Format

```json
{
  "nodes": [
    {
      "id": "n1",
      "type": "trigger",
      "name": "Start",
      "position": { "x": 80, "y": 200 },
      "config": { "type": "manual", "sampleData": {} },
      "continueOnFail": false,
      "retryOnFail": true,
      "maxRetries": 3
    },
    {
      "id": "n2",
      "type": "slack",
      "name": "Notify Team",
      "position": { "x": 360, "y": 200 },
      "credentialId": "cred-uuid-here",
      "config": {
        "action": "send_message",
        "params": {
          "channel": "#alerts",
          "text": "Hello from {{ $input.name }}!"
        }
      }
    }
  ],
  "edges": [
    { "id": "e1", "source": "n1", "target": "n2" }
  ]
}
```

## Multi-tenancy

Every API call is scoped to a tenant via API key. Isolation is enforced at:
- API middleware (tenant lookup per request)
- Queue level (prefixed `flowforge:{tenantId}:executions`)
- Worker level (one BullMQ Worker per tenant)
- DB level (every query filters by `tenantId`)

## Running Tests

```bash
# Start infra + seed first
make setup

# Run integration tests
make test
# or
npx ts-node src/tests/integration.test.ts
```

## Production Deployment

```bash
# Build
make build

# Docker (API + Worker separately)
docker build -f Dockerfile -t flowforge-api .
docker build -f Dockerfile.worker -t flowforge-worker .

# Or use docker-compose (uncomment production services in docker-compose.yml)
docker-compose --profile production up -d
```

**Required env vars for production:**
- `DATABASE_URL` — PostgreSQL connection string
- `REDIS_HOST` — Redis host
- `CREDENTIAL_ENCRYPTION_KEY` — 32+ char random string (NEVER change after first use)
- `API_SECRET` — Admin key
- `NODE_ENV=production`
