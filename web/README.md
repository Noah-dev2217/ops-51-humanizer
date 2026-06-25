# OPS-51 Web — Humanizer Loop (Phase 2)

Next.js 14 (App Router) front end + loop logic for the FascinateCopy AI
Humanizer. Paste a draft, pick a platform, and the app loops Claude rewrites
against the Phase-1 heuristic detector until the draft passes its platform
threshold (or 5 rewrites in), streaming each attempt to the UI live.

This is **Phase 2, local dev only**. The detector runs locally over HTTP; no
Vercel/Hostinger deploy yet.

## Architecture

```
[Next.js]
  app/page.tsx ............ paste box, platform dropdown, live attempt stream, result
  app/api/humanize/route.ts  the loop — SSE stream of attempts, persists to Supabase
  lib/detector.ts ........ POST {text,platform} -> {DETECTOR_URL}/score
  lib/rewriter.ts ........ Claude Sonnet 4.6 rewrite, steered by the detector's issues
  lib/supabase.ts ........ sessions + attempts persistence (service role)
  lib/platform-configs.ts  per-platform rewriter guidance + system prompt template
```

The loop returns the **best** attempt (highest score) on max-attempts, not the
last — Claude doesn't always improve monotonically.

## Prerequisites

- Node 18.18+ (or 20+).
- **The Phase-1 detector must be running** (see `../detector/README.md`):
  ```bash
  cd ../detector
  uvicorn app.main:app --reload          # serves http://127.0.0.1:8000
  ```
- An Anthropic API key (for the rewriter).
- A Supabase project with the schema applied (for persistence).

## Install

```bash
npm install
```

## Environment

```bash
cp .env.local.example .env.local
```

Then fill in `.env.local`:

| Var | What |
|---|---|
| `DETECTOR_URL` | Detector base origin. Default `http://127.0.0.1:8000`. The app appends `/score`. Used as-is — prod swaps to the HTTPS Hostinger URL. |
| `ANTHROPIC_API_KEY` | Claude key for the rewriter (`claude-sonnet-4-6`). |
| `SUPABASE_URL` | Base project URL, e.g. `https://yqipwqvxjbbyitecwonu.supabase.co` (not the `/rest/v1/` path). |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key (server-side only). |
| `HUMANIZE_MAX_ATTEMPTS` | Optional, default 5. |

> Use `127.0.0.1` rather than `localhost` for `DETECTOR_URL` to avoid
> Node-on-Windows IPv6 resolution issues against a `0.0.0.0`-bound uvicorn.

If Supabase vars are missing, the app still runs — persistence is skipped with a
console warning (handy before Supabase is wired up).

## Apply the Supabase schema

The migration is `supabase/migrations/0001_initial.sql`. Apply it any of:

- **Supabase dashboard** → SQL Editor → paste the file → Run.
- **Supabase CLI**: `supabase db push` (from a linked project), or
  `supabase db execute --file supabase/migrations/0001_initial.sql`.
- **psql**: `psql "$SUPABASE_DB_URL" -f supabase/migrations/0001_initial.sql`.

It creates `sessions` and `attempts` (with on-delete cascade + an index on
`attempts(session_id, attempt_number)`). The `attempts` table also stores the
full rewriter system prompt/response and token counts for debugging.

## Run

```bash
npm run dev      # http://localhost:3000
```

Make sure the detector is running first (above).

## Sample test inputs

Paste these to exercise the three outcomes:

**1. Passes immediately (human voice).** Platform: **Reddit**.
```
honestly the best advice i can give is just start. portfolio matters way less than people think, you can rewrite samples later. send like 20 cold dms a day, get told no a bunch, figure out what actually makes people reply. that's the whole game.
```

**2. Fails, then the loop rewrites (AI LinkedIn).** Platform: **LinkedIn**.
```
Excited to announce the launch of our latest product! After months of dedication, our team has built something truly special — a solution designed to elevate your workflow and unlock new levels of productivity. Drop your thoughts below — what would you want to see in your ideal productivity tool?
```

**3. Fails, then rewrites (AI outreach).** Platform: **Outreach**.
```
Hi [Name], I hope this email finds you well. I came across your company and was impressed by your innovative approach. I'd love to explore how we might collaborate to elevate your marketing efforts and unlock significant growth. Looking forward to hearing from you. Best regards.
```

For a larger pool, `../docs/calibration_set.json` has 20 AI + 20 human samples.

## Testing the SSE stream directly

The endpoint streams Server-Sent Events. `EventSource` is GET-only, so the UI
(and any test client) POSTs and reads the response body as a stream. Quick Node
check without the UI:

```bash
node -e '
const body=JSON.stringify({text:"Excited to announce our launch — unlock new levels of productivity!",platform:"linkedin"});
fetch("http://localhost:3000/api/humanize",{method:"POST",headers:{"Content-Type":"application/json"},body}).then(async r=>{
  const rd=r.body.getReader(),dec=new TextDecoder();let buf="";
  for(;;){const{done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});
    let i;while((i=buf.indexOf("\n\n"))>=0){const f=buf.slice(0,i);buf=buf.slice(i+2);
      const l=f.split("\n").find(x=>x.startsWith("data:"));if(l)console.log(JSON.parse(l.slice(5)));}}});
'
```

Each frame is `data: <json>\n\n` with `type` of `attempt`, `complete`, or
`error`. `complete.data.final` is the best attempt; `error.data` still carries
`best` + `attempts` so progress is never lost.

## Build

```bash
npm run build
```

## Deploy

Deferred to the post-checkpoint phase: deploy the detector to Hostinger, switch
`DETECTOR_URL` to the HTTPS URL, then deploy this app to Vercel with project-level
password protection. Not done yet.
