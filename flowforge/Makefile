# FlowForge Makefile — one-command development & deployment

.PHONY: help dev infra migrate seed worker api frontend build test clean

help:
	@echo "FlowForge Commands:"
	@echo "  make dev        — Start everything (infra + api + worker + frontend)"
	@echo "  make infra      — Start PostgreSQL + Redis via Docker Compose"
	@echo "  make migrate    — Run DB migrations"
	@echo "  make seed       — Seed demo data"
	@echo "  make api        — Start API server only"
	@echo "  make worker     — Start worker only"
	@echo "  make frontend   — Start frontend dev server"
	@echo "  make build      — Build for production"
	@echo "  make test       — Run integration tests"
	@echo "  make clean      — Stop Docker, remove data"

infra:
	docker-compose up -d
	@echo "Waiting for services..."
	@sleep 3
	@docker-compose ps

migrate:
	npx prisma migrate dev --name init

seed:
	npx ts-node src/db/seed.ts

install:
	npm install
	cd frontend && npm install

dev: infra
	@echo "Starting API + Worker + Frontend..."
	npm run dev &
	cd frontend && npm run dev &
	wait

api:
	npx ts-node-dev --respawn --transpile-only src/api/server.ts

worker:
	npx ts-node-dev --respawn --transpile-only src/worker/worker.ts

frontend:
	cd frontend && npm run dev

build:
	npm run build
	cd frontend && npm run build

test:
	npx ts-node src/tests/integration.test.ts

clean:
	docker-compose down -v
	rm -rf dist frontend/dist node_modules frontend/node_modules

setup: install infra
	@sleep 4
	$(MAKE) migrate
	$(MAKE) seed
	@echo ""
	@echo "✓ FlowForge is ready!"
	@echo "  Run 'make dev' to start everything"
