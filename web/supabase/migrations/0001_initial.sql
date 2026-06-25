-- OPS-51 humanizer — initial schema.
-- Apply via the Supabase SQL editor, `supabase db push`, or psql (see web/README.md).

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  user_email text,
  platform text not null,
  original_text text not null,
  final_text text,
  final_score int,
  status text,                       -- 'passed' | 'max_attempts' | 'error'
  attempt_count int default 0
);

create table if not exists attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions(id) on delete cascade,
  attempt_number int not null,
  text text not null,
  score int not null,
  issues jsonb,
  is_rewrite boolean default false,
  created_at timestamptz default now(),

  -- Phase-2 debugging columns (spec "Open implementation questions": store the
  -- full rewriter prompt/response so we can debug "why did Claude rewrite it
  -- that way"). Null on attempt 0 (the original draft, which had no rewrite).
  rewrite_system_prompt text,
  rewrite_response text,
  prompt_tokens int,
  completion_tokens int
);

create index if not exists attempts_session_attempt_idx
  on attempts (session_id, attempt_number);
