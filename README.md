# AI ARENA — AI Tech Fest Management Platform

**Tagline:** *Think. Create. Innovate. Conquer.*

A full-stack event management platform for hosting collegiate AI technical fests with separate **Admin Control** and **Participant** portals, real-time SSE synchronization, server-enforced timers & buzzers, file uploads, and a multi-stage interactive **AI Riddle Escape Room**.

## Tech Stack
- **Framework:** Next.js 15 (App Router) + TypeScript
- **Styling:** Tailwind CSS v4 (Dark theme, glassmorphism, neural particle canvas)
- **Database:** PostgreSQL (`pg` for Supabase/external PostgreSQL, or embedded local PostgreSQL via `@electric-sql/pglite` when `DATABASE_URL` is omitted)
- **Authentication:** `bcryptjs` password hashing + HS256 HTTP-only JWT session cookies (`jose`)
- **Storage:** Supabase Storage (`reference-assets` & `submissions` buckets) or secure local storage (`.storage/`) served via authenticated API routes
- **Realtime:** Server-Sent Events (`/api/realtime/stream`)

## Quick Start (Zero-Config Local PostgreSQL Mode)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env.local` (already templated from `.env.example`):
   - Default local mode automatically initializes an embedded PostgreSQL database in `.data/pgdata/`.
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000)

## Production Supabase / PostgreSQL Configuration

1. Run `supabase/migrations/001_initial_schema.sql` and `supabase/migrations/002_supabase_rls_and_storage.sql` in your Supabase SQL Editor.
2. Copy `.env.example` to `.env.local` and set:
   - `DATABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `JWT_SECRET`
   - `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD`
3. Build and run:
   ```bash
   npm run build
   npm start
   ```
