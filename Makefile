.DEFAULT_GOAL := help
.PHONY: help setup hooks dev check test e2e gravity serve phone sweep sheet sag bra bra-check gallery shapes outlines export poses

help: ## List targets
	@grep -E '^[a-z0-9-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-8s %s\n", $$1, $$2}'
setup: ## Install locked dependencies and the browser for e2e
	npm ci && npx playwright install chromium
hooks: ## Run `make check` before every push
	git config core.hooksPath .githooks
dev: ## Start the app (picks a free port)
	npm run dev
check: ## Fast gate: types and tests
	npx tsc --noEmit && npx vitest run
test: check
e2e: ## Browser acceptance test
	npm run e2e
serve: ## Run the app with accounts on this computer (SQLite; see .env.example)
	npm run build && node $(if $(wildcard .env),--env-file=.env) server/main.ts
phone: ## Serve the built app to phones on your network
	npm run build && npx vite preview --host
sweep: ## Rewrite docs/size-reach.md
	npm run sweep
sheet: ## Render docs/img/size-sheet-uk.png and -us.png for review by eye
	npm run sheet

sag: ## Render sizes against sag levels, clothed
	npm run build
	node scripts/render_sag.ts
bra: ## Render bodies without a bra and in every style, clothed
	npm run build
	node scripts/render_bra.ts && node scripts/render_bra.ts docs/img/bikini-sheet && node scripts/render_bra.ts docs/img/lingerie-worn
poses: ## Render bodies in every pose, clothed
	npm run build
	node scripts/render_pose.ts
gallery: ## Redo the gallery's meshes and pictures after changing a pattern or a garment's fit
	node scripts/bake_gallery.ts && npm run build && node scripts/render_gallery.ts
bra-check: ## Check cover and crossing for every style, size and preset (slow)
	node scripts/check_bra.ts
gravity: ## Rewrite docs/gravity-check.md
	node scripts/gravity_check.ts
shapes: ## Rewrite docs/shape-checks.md
	npm run shapes
outlines: ## Rewrite docs/outlines.svg
	npm run outlines
export: ## Rebuild public/model from an Anny checkout: make export ANNY=path
	npm run export -- $(ANNY)
