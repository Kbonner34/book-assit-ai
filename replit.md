# Book Assist AI

An AI-powered marketing, devotional content, manuscript analysis, and optimization platform for self-published authors. Tagline: "Turn your book into months of content."

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, proxied at `/api`)
- `pnpm --filter @workspace/book-assist run dev` — run the React frontend (port 25330, proxied at `/`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 at `artifacts/api-server`
- Frontend: React + Vite at `artifacts/book-assist`
- DB: PostgreSQL + Drizzle ORM (`lib/db`)
- Auth: Clerk (`@clerk/react` on frontend, `@clerk/express` on server)
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec at `lib/api-spec/openapi.yaml`)
- Object storage: Google Cloud Storage via Replit object storage
- Build: esbuild (CJS bundle)

## Where things live

- `lib/db/src/schema/` — DB schema (books, manuscriptAnalysis, contentItems, devotionals, optimizationReports)
- `lib/api-spec/openapi.yaml` — OpenAPI spec, source of truth for all API contracts
- `lib/api-client-react/` — Generated React Query hooks (from Orval)
- `lib/api-zod/` — Generated Zod schemas (from Orval)
- `artifacts/api-server/src/routes/` — All Express route handlers
- `artifacts/book-assist/src/pages/` — All frontend pages

## Architecture decisions

- Contract-first API: OpenAPI spec is the source of truth; hooks and schemas are generated from it
- All routes require Clerk auth via `getAuth(req)` — userId gates all data queries
- Content generation uses rich template-based synthesis (ready to swap in real OpenAI calls)
- Manuscript analysis simulates async processing with setTimeout; real version would queue background jobs
- Object storage uses GCS signed URLs — client uploads directly, server only generates the URL

## Product

Book Assist AI helps self-published authors turn their manuscripts into months of marketing content. Features include:
- **Books** — Create and manage your book portfolio
- **Manuscript Upload & Analysis** — Upload PDF/DOCX and get AI-generated chapter summaries, quotes, themes, devotional ideas, promotional angles, scripture references, and discussion questions
- **Content Generator** — Generate platform-specific social content for Instagram, Facebook, LinkedIn, TikTok, Threads, Pinterest, Twitter/X, and YouTube Shorts
- **Devotionals** — Auto-generate weekly devotional series from your book
- **Optimization** — Score your Amazon listing (title, blurb, keywords, description) and get an optimized version with press release and back cover copy
- **Content Calendar** — View all generated content in a date-organized calendar
- **Dashboard** — High-level stats: total books, content pieces, devotionals, publish status

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Always run `pnpm run typecheck:libs` before `pnpm --filter @workspace/api-server run typecheck` when DB schema changes — the lib must be rebuilt first
- The API server uses `req.log` (pino), never `console.log`
- Clerk proxy URL is injected via `VITE_CLERK_PROXY_URL` env var; auth routes are proxied at `/api/clerk-proxy`
- After changing the OpenAPI spec, run codegen before typechecking the frontend

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
