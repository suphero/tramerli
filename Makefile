# tramerli — Next.js app on Cloudflare (Worker: tramerli).
# Normally auto-deployed by Workers Builds on push to main; these are manual
# escape hatches. Uses your existing wrangler OAuth login (`npx wrangler whoami`).
# The ingest cron Worker now lives in its own repo: suphero/tramerli-ingest.

.DEFAULT_GOAL := help
.PHONY: help deploy test preview dev

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) \
		| awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-8s\033[0m %s\n", $$1, $$2}'

deploy: ## Build + deploy the app Worker
	npm run deploy

test: ## Run tests
	npm test

preview: ## Local Worker preview via wrangler
	npm run preview

dev: ## next dev
	npm run dev
