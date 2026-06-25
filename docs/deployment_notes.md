# Deployment Notes — OPS-51

Quick reference for deploying both pieces. Assumes you've used Hostinger VPS, Vercel, and Supabase before (the FC stack is consistent across projects).

## 1. Detector → Hostinger VPS

### After Phase 1 completes, in the `/detector` directory

Claude Code will have generated a Dockerfile. Build and verify locally first:

```bash
cd detector
docker build -t fc-humanizer-detector .
docker run -p 8000:8000 fc-humanizer-detector
# In another terminal:
curl -X POST http://localhost:8000/score \
  -H "Content-Type: application/json" \
  -d '{"text":"Great question! In today'\''s landscape...","platform":"reddit"}'
```

You should see a score response with issues array. If it works locally, deploy.

### Deploy to VPS

Two options depending on what you already have running:

**Option A — Add to existing docker-compose stack** (recommended, consistent with IG Lead Discovery pattern):

Add to your VPS's main `docker-compose.yml`:

```yaml
services:
  humanizer-detector:
    build: ./fc-humanizer-detector
    container_name: fc-humanizer-detector
    restart: unless-stopped
    ports:
      - "8001:8000"  # use 8001 externally if 8000 is taken
    environment:
      - PYTHONUNBUFFERED=1
```

Then expose via your existing reverse proxy (nginx or traefik) with TLS. Subdomain suggestion: `detector.fascinatecopy.io` or `humanizer-api.fascinatehq.com`.

**Option B — Standalone container**:

```bash
# On the VPS
git clone <your-repo-url>
cd ops-51-humanizer/detector
docker build -t fc-humanizer-detector .
docker run -d \
  --name humanizer-detector \
  --restart unless-stopped \
  -p 8001:8000 \
  fc-humanizer-detector
```

Then handle HTTPS via nginx config or Caddy.

### Verify deploy

```bash
curl https://detector.fascinatecopy.io/score \
  -H "Content-Type: application/json" \
  -d '{"text":"test message","platform":"reddit"}'
```

Should return a score response. Save the public URL — Phase 2 needs it.

### Updating the detector (after V1.1 tuning)

Banned vocab and structural pattern changes live in JSON config files. The detector reloads on each request, so updates are instant:

```bash
# On the VPS, inside the container or volume-mounted config dir
nano app/config/banned_vocab.json
# Save, no restart needed
```

For code changes (new rules, scoring logic), rebuild the image and restart the container.

---

## 2. Supabase setup

### Create project

1. supabase.com → new project
2. Region: closest to Hostinger VPS (or to Vercel deployment region)
3. Free tier is fine for V1 internal use

### Apply schema migration

Claude Code generates the migration at `/web/supabase/migrations/0001_initial.sql`. Apply it via the Supabase SQL editor:

1. Project dashboard → SQL Editor → New query
2. Paste the migration SQL
3. Run

Verify tables exist in Table Editor: `sessions` and `attempts` with the indexes.

### Get credentials

Project Settings → API:
- `Project URL` → `SUPABASE_URL`
- `anon public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY` (only needed if frontend calls Supabase directly)
- `service_role secret` key → `SUPABASE_SERVICE_ROLE_KEY` (server-side only, NEVER expose to frontend)

### Row Level Security

For V1 internal use behind Vercel password protection, RLS is overkill. But if Phase 3 opens this to clients, enable RLS and add policies before that happens.

---

## 3. Frontend → Vercel

### After Phase 2 local testing is clean

```bash
cd web
vercel login  # if not already
vercel link   # link to a new project, name it fc-humanizer or similar
```

### Set environment variables

Either via dashboard (Project Settings → Environment Variables) or CLI:

```bash
vercel env add ANTHROPIC_API_KEY production
vercel env add DETECTOR_URL production
vercel env add SUPABASE_URL production
vercel env add SUPABASE_SERVICE_ROLE_KEY production
vercel env add MAX_ATTEMPTS production    # value: 5
vercel env add REWRITER_MODEL production  # value: claude-sonnet-4-6
```

For local dev, mirror these in `.env.local` (gitignored).

### Deploy

```bash
vercel --prod
```

### Enable password protection

This is the auth layer for V1. Vercel project → Settings → Deployment Protection → Vercel Authentication or Password Protection.

- For team-only use: Vercel Authentication (limits to Vercel team members)
- For broader internal sharing: Password Protection (single password shared with team)

Pick one. Password Protection is simpler for non-Vercel-account team members.

### Custom domain (optional)

Project → Settings → Domains → add e.g. `humanizer.fascinatecopy.io`. Point the CNAME at Vercel per their instructions.

---

## 4. Common gotchas

**Detector URL CORS errors from the Next.js route**: server-side fetch from the Next.js API route does not trigger CORS. If you're seeing CORS errors, you're calling the detector from the frontend directly — refactor to call via the API route.

**Streaming response gets buffered by Vercel's CDN**: ensure the route returns `Cache-Control: no-cache, no-transform` headers and uses `Content-Type: text/event-stream`. Without these, SSE doesn't work on Vercel.

**Anthropic API rate limits hit during testing**: 5 attempts × multiple concurrent users = lots of calls. If you hit limits during team review, either add request queuing in the API route or upgrade the Anthropic tier.

**Supabase service role key accidentally in client bundle**: this is a security incident. Check that the key is only imported from server-side code (route handlers, server components), never from `'use client'` files.

**Calibration tuning across deploys**: when you update the banned vocab JSON on the VPS, version it in git too. The deployed detector and the local repo can drift if you only edit on the server. Make config changes in the repo, commit, pull on the VPS.

---

## 5. Cost expectations (rough)

For V1 internal use, ~50-100 humanize sessions per week:

- **Anthropic Claude API**: ~$5-15/week (Sonnet 4.6, 5 attempts × ~1500 tokens each)
- **Supabase**: $0 (free tier)
- **Vercel**: $0 (hobby tier, sufficient for internal use)
- **Hostinger VPS**: $0 incremental (you're already running it)

Total V1 cost: under $20/week even with heavy team usage. Scales linearly if usage grows.

If costs spike unexpectedly: check the attempts table for sessions with high attempt_count — those are likely costing more than they should. Either tune thresholds or add a hard cost cap per session.
