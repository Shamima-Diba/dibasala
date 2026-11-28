-- =============================================================================
-- dibashala: free English practice, earned-token "Premium", SSC 2027 readiness
-- =============================================================================
-- 1. Mission: DIBASALA is 100% free. The paid SSLCOMMERZ plans (0 subscribers,
--    0 orders at the time of writing) are deactivated, not dropped, so history
--    and FKs stay intact and nothing can be sold.
-- 2. AI budgets per learner AND per project per day (Asia/Dhaka). The global
--    cap keeps the free Gemini/Google-Search allowance from being exhausted
--    by a handful of heavy users.
-- 3. Tokens are minted only from server-awarded XP (xp_events), capped per
--    day, and spent only through SECURITY DEFINER RPCs. Nobody can write the
--    ledger directly; refunds are service-role only.
-- 4. Speaking sessions earn XP only after >= 4 real learner turns that the
--    edge function persisted (learners cannot insert ai_messages).
-- 5. SSC 2027 (full syllabus): English 1st/2nd paper blueprint with marks,
--    2027 chapter map for every subject, official exam timetable, and a
--    grammar practice course that reuses offline bundles + server grading +
--    spaced review.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Free forever: retire paid plans
-- ---------------------------------------------------------------------------
update public.subscription_plans set active = false where active;
comment on table public.subscription_plans is
  'RETIRED: DIBASALA is free. Premium is earned with tokens (see token_ledger). Kept only for history.';

-- ---------------------------------------------------------------------------
-- 2. Conversation kinds (tutor | speaking | ask | research)
-- ---------------------------------------------------------------------------
alter table public.ai_conversations
  add column if not exists kind text not null default 'tutor',
  add column if not exists scenario text;
alter table public.ai_conversations drop constraint if exists ai_conversations_kind_check;
alter table public.ai_conversations add constraint ai_conversations_kind_check
  check (kind in ('tutor', 'speaking', 'ask', 'research'));
alter table public.ai_conversations drop constraint if exists ai_conversations_scenario_check;
alter table public.ai_conversations add constraint ai_conversations_scenario_check
  check (scenario is null or scenario ~ '^[a-z0-9_-]{1,64}$');
create index if not exists idx_ai_conversations_user_kind on public.ai_conversations (user_id, kind, updated_at desc);

-- ---------------------------------------------------------------------------
-- 3. AI budgets
-- ---------------------------------------------------------------------------
create table if not exists public.ai_limits (
  bucket text primary key check (bucket in ('speaking', 'ask', 'research')),
  per_user_daily integer not null check (per_user_daily between 0 and 1000),
  global_daily integer not null check (global_daily between 0 and 1000000),
  note text not null default ''
);
insert into public.ai_limits (bucket, per_user_daily, global_daily, note) values
  ('speaking', 80, 20000, 'One request = one spoken turn (text only, ~1 KB).'),
  ('ask',      40, 10000, 'Instant English Q&A.'),
  ('research',  5,   150, 'Google Search grounding: 5,000 free/month on Gemini 3+ (~166/day). Keep under it.')
on conflict (bucket) do nothing;
alter table public.ai_limits enable row level security;
drop policy if exists "anyone reads ai limits" on public.ai_limits;
create policy "anyone reads ai limits" on public.ai_limits for select to anon, authenticated using (true);
revoke insert, update, delete on public.ai_limits from anon, authenticated;
grant select on public.ai_limits to anon, authenticated;

create table if not exists public.ai_usage_buckets (
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_date date not null,
  bucket text not null references public.ai_limits (bucket),
  request_count integer not null default 0 check (request_count >= 0),
  primary key (user_id, usage_date, bucket)
);
alter table public.ai_usage_buckets enable row level security;
drop policy if exists "learners read own ai buckets" on public.ai_usage_buckets;
create policy "learners read own ai buckets" on public.ai_usage_buckets for select to authenticated
  using (user_id = (select auth.uid()));
revoke insert, update, delete on public.ai_usage_buckets from anon, authenticated;
grant select on public.ai_usage_buckets to authenticated;

create table if not exists public.ai_usage_global (
  usage_date date not null,
  bucket text not null references public.ai_limits (bucket),
  request_count integer not null default 0 check (request_count >= 0),
  primary key (usage_date, bucket)
);
alter table public.ai_usage_global enable row level security;   -- no policies: invisible to clients
revoke all on public.ai_usage_global from anon, authenticated;

create or replace function private.dhaka_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Dhaka')::date $$;

-- Atomically consume one unit from the learner's and the project's budget.
-- Raises P0001 'user_limit' / 'global_limit'; the surrounding statement (and
-- therefore both increments) rolls back, so a refusal never costs anything.
create or replace function private.consume_ai_budget(p_user_id uuid, p_bucket text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_today date := private.dhaka_today();
  v_lim public.ai_limits%rowtype;
  v_user_count integer;
  v_global_count integer;
begin
  select * into v_lim from public.ai_limits where bucket = p_bucket;
  if not found then raise exception 'unknown bucket' using errcode = '22023'; end if;

  insert into public.ai_usage_global as g (usage_date, bucket, request_count) values (v_today, p_bucket, 1)
  on conflict (usage_date, bucket) do update set request_count = g.request_count + 1
    where g.request_count < v_lim.global_daily
  returning request_count into v_global_count;
  if v_global_count is null or v_global_count > v_lim.global_daily then
    raise exception 'global_limit' using errcode = 'P0001', hint = p_bucket;
  end if;

  insert into public.ai_usage_buckets as u (user_id, usage_date, bucket, request_count) values (p_user_id, v_today, p_bucket, 1)
  on conflict (user_id, usage_date, bucket) do update set request_count = u.request_count + 1
    where u.request_count < v_lim.per_user_daily
  returning request_count into v_user_count;
  if v_user_count is null or v_user_count > v_lim.per_user_daily then
    raise exception 'user_limit' using errcode = 'P0001', hint = p_bucket;
  end if;
  return v_lim.per_user_daily - v_user_count;   -- remaining today
end $$;
revoke all on function private.consume_ai_budget(uuid, text) from public, anon, authenticated;

-- Public wrapper for the free buckets. Research is consumed inside begin_research.
create or replace function public.consume_ai_budget(p_bucket text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '28000'; end if;
  if p_bucket not in ('speaking', 'ask') then raise exception 'bucket not allowed' using errcode = '22023'; end if;
  return private.consume_ai_budget(v_uid, p_bucket);
end $$;
revoke all on function public.consume_ai_budget(text) from public, anon;
grant execute on function public.consume_ai_budget(text) to authenticated;

-- Close a pre-existing hole: the legacy per-user quota RPC must never be
-- callable with an arbitrary user id by clients (it is service-role only).
revoke all on function public.consume_ai_quota(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Token economy (earned Premium)
-- ---------------------------------------------------------------------------
create table if not exists public.token_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  delta integer not null check (delta <> 0 and delta between -1000 and 1000),
  reason text not null check (reason in ('earn', 'spend_research', 'refund_research')),
  ref_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, reason, ref_id)          -- idempotency: one mint/spend/refund per source
);
create index if not exists idx_token_ledger_user_time on public.token_ledger (user_id, created_at desc);
alter table public.token_ledger enable row level security;
drop policy if exists "learners read own tokens" on public.token_ledger;
create policy "learners read own tokens" on public.token_ledger for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.token_ledger from anon, authenticated;
grant select on public.token_ledger to authenticated;

create or replace function private.token_balance(p_user_id uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(delta), 0)::integer from public.token_ledger where user_id = p_user_id
$$;
revoke all on function private.token_balance(uuid) from public, anon, authenticated;

create or replace function private.token_tier(p_lifetime integer) returns text
language sql immutable set search_path = '' as $$
  select case when p_lifetime >= 400 then 'gold' when p_lifetime >= 150 then 'silver'
              when p_lifetime >= 50 then 'bronze' else 'starter' end
$$;
create or replace function private.research_cost(p_tier text) returns integer
language sql immutable set search_path = '' as $$
  select case p_tier when 'gold' then 10 when 'silver' then 12 else 15 end
$$;

-- Mint tokens from XP: 1 token per 5 XP (min 1), max 30 tokens per Dhaka day.
-- lesson 10 XP → 2, quiz pass 30 → 6, mastered review 15 → 3, speaking 10 → 2.
create or replace function private.mint_tokens_for_xp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_cap constant integer := 30;
  v_today date := private.dhaka_today();
  v_earned_today integer;
  v_mint integer;
begin
  if new.amount <= 0 then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('tokens:' || new.user_id::text, 0));
  select coalesce(sum(delta), 0) into v_earned_today from public.token_ledger
   where user_id = new.user_id and reason = 'earn'
     and (created_at at time zone 'Asia/Dhaka')::date = v_today;
  v_mint := least(greatest(new.amount / 5, 1), v_cap - v_earned_today);
  if v_mint > 0 then
    insert into public.token_ledger (user_id, delta, reason, ref_id)
    values (new.user_id, v_mint, 'earn', new.id)
    on conflict (user_id, reason, ref_id) do nothing;
  end if;
  return new;
end $$;
revoke all on function private.mint_tokens_for_xp() from public, anon, authenticated;
drop trigger if exists xp_events_mint_tokens on public.xp_events;
create trigger xp_events_mint_tokens after insert on public.xp_events
  for each row execute function private.mint_tokens_for_xp();

-- ---------------------------------------------------------------------------
-- 5. Deep research requests (token-gated)
-- ---------------------------------------------------------------------------
create table if not exists public.research_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  query text not null check (char_length(query) between 8 and 500),
  cost integer not null check (cost between 1 and 100),
  status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  answer text check (answer is null or char_length(answer) <= 12000),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists idx_research_requests_user_time on public.research_requests (user_id, created_at desc);
create index if not exists idx_research_requests_pending on public.research_requests (created_at) where status = 'pending';
alter table public.research_requests enable row level security;
drop policy if exists "learners read own research" on public.research_requests;
create policy "learners read own research" on public.research_requests for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.research_requests from anon, authenticated;
grant select on public.research_requests to authenticated;

-- Internal: refund one failed/stale request exactly once.
create or replace function private.refund_research(p_request_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.research_requests%rowtype;
begin
  update public.research_requests set status = 'failed', finished_at = now()
   where id = p_request_id and status = 'pending' returning * into r;
  if found then
    insert into public.token_ledger (user_id, delta, reason, ref_id)
    values (r.user_id, r.cost, 'refund_research', r.id)
    on conflict (user_id, reason, ref_id) do nothing;
  end if;
end $$;
revoke all on function private.refund_research(uuid) from public, anon, authenticated;

-- Learner-callable: reserve tokens + budget for one research query.
-- Errors: 28000 sign in · 22023 bad query · P0001 user_limit|global_limit|insufficient_tokens
create or replace function public.begin_research(p_query text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_q text := btrim(coalesce(p_query, ''));
  v_lifetime integer; v_tier text; v_cost integer; v_balance integer; v_id uuid; v_stale uuid;
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '28000'; end if;
  if char_length(v_q) < 8 or char_length(v_q) > 500 then
    raise exception 'query must be 8-500 characters' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('tokens:' || v_uid::text, 0));

  -- A crashed edge function must never eat tokens: refund stale reservations.
  for v_stale in select id from public.research_requests
                  where user_id = v_uid and status = 'pending' and created_at < now() - interval '5 minutes'
  loop perform private.refund_research(v_stale); end loop;

  select coalesce(sum(delta), 0) into v_lifetime from public.token_ledger where user_id = v_uid and reason = 'earn';
  v_tier := private.token_tier(v_lifetime);
  v_cost := private.research_cost(v_tier);
  v_balance := private.token_balance(v_uid);
  if v_balance < v_cost then
    raise exception 'insufficient_tokens' using errcode = 'P0001', detail = format('balance=%s cost=%s', v_balance, v_cost);
  end if;
  perform private.consume_ai_budget(v_uid, 'research');

  insert into public.research_requests (user_id, query, cost) values (v_uid, v_q, v_cost) returning id into v_id;
  insert into public.token_ledger (user_id, delta, reason, ref_id) values (v_uid, -v_cost, 'spend_research', v_id);
  return jsonb_build_object('request_id', v_id, 'cost', v_cost, 'balance', v_balance - v_cost, 'tier', v_tier);
end $$;
revoke all on function public.begin_research(text) from public, anon;
grant execute on function public.begin_research(text) to authenticated;

-- Service-role only: settle a reservation (success stores the answer, failure refunds).
create or replace function public.finish_research(p_request_id uuid, p_ok boolean, p_answer text, p_sources jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_ok then
    update public.research_requests
       set status = 'done', answer = left(p_answer, 12000),
           sources = case when jsonb_typeof(p_sources) = 'array' then p_sources else '[]'::jsonb end,
           finished_at = now()
     where id = p_request_id and status = 'pending';
  else
    perform private.refund_research(p_request_id);
  end if;
end $$;
revoke all on function public.finish_research(uuid, boolean, text, jsonb) from public, anon, authenticated;
grant execute on function public.finish_research(uuid, boolean, text, jsonb) to service_role;

-- Learner wallet summary for the UI.
create or replace function public.my_token_wallet() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_today date := private.dhaka_today();
  v_lifetime integer; v_today_earned integer; v_tier text; v_used integer; v_lim public.ai_limits%rowtype;
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '28000'; end if;
  select coalesce(sum(delta), 0) into v_lifetime from public.token_ledger where user_id = v_uid and reason = 'earn';
  select coalesce(sum(delta), 0) into v_today_earned from public.token_ledger
   where user_id = v_uid and reason = 'earn' and (created_at at time zone 'Asia/Dhaka')::date = v_today;
  v_tier := private.token_tier(v_lifetime);
  select * into v_lim from public.ai_limits where bucket = 'research';
  select coalesce(max(request_count), 0) into v_used from public.ai_usage_buckets
   where user_id = v_uid and usage_date = v_today and bucket = 'research';
  return jsonb_build_object(
    'balance', private.token_balance(v_uid),
    'lifetime_earned', v_lifetime,
    'earned_today', v_today_earned,
    'daily_earn_cap', 30,
    'tier', v_tier,
    'next_tier_at', case v_tier when 'starter' then 50 when 'bronze' then 150 when 'silver' then 400 else null end,
    'research_cost', private.research_cost(v_tier),
    'research_left_today', greatest(v_lim.per_user_daily - v_used, 0)
  );
end $$;
revoke all on function public.my_token_wallet() from public, anon;
grant execute on function public.my_token_wallet() to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Speaking practice → XP (→ tokens via trigger)
-- ---------------------------------------------------------------------------
alter table public.xp_events drop constraint if exists xp_events_source_type_check;
alter table public.xp_events add constraint xp_events_source_type_check
  check (source_type = any (array['lesson_completed', 'quiz_passed', 'review_mastered', 'speaking_practice']));

-- Service role persists every AI exchange (learners have no insert rights).
create or replace function public.append_ai_exchange_v2(
  p_user_id uuid, p_conversation_id uuid, p_kind text, p_scenario text, p_question text, p_answer text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_conv uuid := p_conversation_id;
begin
  if p_user_id is null then raise exception 'p_user_id required' using errcode = '22004'; end if;
  if p_kind not in ('tutor', 'speaking', 'ask', 'research') then raise exception 'bad kind' using errcode = '22023'; end if;
  if v_conv is null then
    insert into public.ai_conversations (user_id, title, kind, scenario)
    values (p_user_id, left(btrim(p_question), 80), p_kind, p_scenario) returning id into v_conv;
  else
    update public.ai_conversations set updated_at = now()
     where id = v_conv and user_id = p_user_id and kind = p_kind;
    if not found then raise exception 'conversation not found' using errcode = 'P0002'; end if;
    if (select count(*) from public.ai_messages where conversation_id = v_conv) >= 200 then
      raise exception 'conversation is full' using errcode = 'P0001';
    end if;
  end if;
  insert into public.ai_messages (conversation_id, role, content)
  values (v_conv, 'user', left(p_question, 8000)), (v_conv, 'assistant', left(p_answer, 8000));
  return v_conv;
end $$;
revoke all on function public.append_ai_exchange_v2(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.append_ai_exchange_v2(uuid, uuid, text, text, text, text) to service_role;

-- Learner-callable. 10 XP per speaking session with >= 4 learner turns,
-- at most 3 rewarded sessions per Dhaka day. Idempotent per conversation.
create or replace function public.complete_speaking_session(p_conversation_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_turns integer; v_today_sessions integer; v_xp integer := 0; v_tokens integer := 0;
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '28000'; end if;
  if not exists (select 1 from public.ai_conversations
                  where id = p_conversation_id and user_id = v_uid and kind = 'speaking') then
    raise exception 'conversation not found' using errcode = 'P0002';
  end if;
  select count(*) into v_turns from public.ai_messages where conversation_id = p_conversation_id and role = 'user';
  if v_turns < 4 then
    return jsonb_build_object('xp_awarded', 0, 'tokens_awarded', 0, 'user_turns', v_turns, 'reason', 'need_4_turns');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('speaking:' || v_uid::text, 0));
  select count(*) into v_today_sessions from public.xp_events
   where user_id = v_uid and source_type = 'speaking_practice'
     and (created_at at time zone 'Asia/Dhaka')::date = private.dhaka_today();
  if v_today_sessions >= 3 and not exists (select 1 from public.xp_events
      where user_id = v_uid and source_type = 'speaking_practice' and source_id = p_conversation_id) then
    return jsonb_build_object('xp_awarded', 0, 'tokens_awarded', 0, 'user_turns', v_turns, 'reason', 'daily_cap');
  end if;
  v_xp := private.award_xp(v_uid, 'speaking_practice', p_conversation_id, 10);
  if v_xp > 0 then
    select coalesce(sum(t.delta), 0) into v_tokens from public.token_ledger t
      join public.xp_events e on e.id = t.ref_id
     where t.user_id = v_uid and t.reason = 'earn' and e.source_type = 'speaking_practice' and e.source_id = p_conversation_id;
  end if;
  return jsonb_build_object('xp_awarded', v_xp, 'tokens_awarded', v_tokens, 'user_turns', v_turns,
                            'reason', case when v_xp > 0 then 'awarded' else 'already_awarded' end);
end $$;
revoke all on function public.complete_speaking_session(uuid) from public, anon;
grant execute on function public.complete_speaking_session(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. SSC 2027: curriculum, marks blueprint, timetable
-- ---------------------------------------------------------------------------
alter table public.curriculum_chapters add column if not exists exam_marks smallint
  check (exam_marks is null or exam_marks between 0 and 100);

insert into public.curriculum_subjects (code, name_bn, name_en, stage, grade_from, grade_to, stream, sort_order)
values ('ssc_english_1', 'ইংরেজি প্রথম পত্র', 'English 1st Paper', 'ssc', 9, 10, 'common', 78)
on conflict (code) do nothing;

-- SSC 2027 runs on the FULL syllabus: every 2026 chapter is examinable.
insert into public.curriculum_chapters (subject_code, chapter_no, title_bn, title_en, in_short_syllabus, syllabus_year)
select subject_code, chapter_no, title_bn, title_en, true, 2027
  from public.curriculum_chapters where syllabus_year = 2026
on conflict (subject_code, chapter_no, syllabus_year) do nothing;

-- NCTB SSC 2027 English question pattern (items = "chapters", with marks).
insert into public.curriculum_chapters (subject_code, chapter_no, title_bn, title_en, in_short_syllabus, syllabus_year, exam_marks) values
  ('ssc_english_1', 1,  'সিন প্যাসেজ — MCQ', 'Seen comprehension: MCQ', true, 2027, 7),
  ('ssc_english_1', 2,  'সিন প্যাসেজ — প্রশ্নের উত্তর', 'Seen comprehension: answering questions', true, 2027, 10),
  ('ssc_english_1', 3,  'সিন প্যাসেজ — শূন্যস্থান পূরণ', 'Seen comprehension: gap filling', true, 2027, 5),
  ('ssc_english_1', 4,  'আনসিন — ইনফরমেশন ট্রান্সফার', 'Unseen passage: information transfer', true, 2027, 5),
  ('ssc_english_1', 5,  'আনসিন — সামারি লিখন', 'Unseen passage: writing summary', true, 2027, 10),
  ('ssc_english_1', 6,  'ম্যাচিং', 'Matching', true, 2027, 5),
  ('ssc_english_1', 7,  'বাক্য পুনর্বিন্যাস', 'Rearranging sentences', true, 2027, 8),
  ('ssc_english_1', 8,  'কবিতা থেকে প্রশ্ন', 'Answering questions from poems', true, 2027, 10),
  ('ssc_english_1', 9,  'গল্প থেকে প্রশ্ন', 'Answering questions from stories', true, 2027, 10),
  ('ssc_english_1', 10, 'গল্প সম্পূর্ণকরণ', 'Completing a story', true, 2027, 15),
  ('ssc_english_1', 11, 'ডায়ালগ লিখন', 'Writing dialogue', true, 2027, 15),
  ('ssc_english_2', 1,  'ক্লু-সহ শূন্যস্থান পূরণ', 'Gap filling with clues', true, 2027, 10),
  ('ssc_english_2', 2,  'সাবস্টিটিউশন টেবিল', 'Substitution table', true, 2027, 5),
  ('ssc_english_2', 3,  'রাইট ফর্ম অফ ভার্বস', 'Right form of verbs', true, 2027, 10),
  ('ssc_english_2', 4,  'বাক্য পরিবর্তন', 'Changing sentences', true, 2027, 10),
  ('ssc_english_2', 5,  'ট্যাগ প্রশ্ন', 'Tag questions', true, 2027, 5),
  ('ssc_english_2', 6,  'সাফিক্স ও প্রিফিক্স', 'Suffixes and prefixes', true, 2027, 5),
  ('ssc_english_2', 7,  'প্রিপজিশন', 'Prepositions', true, 2027, 5),
  ('ssc_english_2', 8,  'কানেক্টর', 'Connectors / linking words', true, 2027, 5),
  ('ssc_english_2', 9,  'বিরামচিহ্ন ও ক্যাপিটালাইজেশন', 'Punctuation and capitalization', true, 2027, 5),
  ('ssc_english_2', 10, 'প্যারাগ্রাফ লিখন', 'Writing a paragraph', true, 2027, 10),
  ('ssc_english_2', 11, 'ই-মেইল / চিঠি / আবেদনপত্র', 'E-mail / letter / application', true, 2027, 10),
  ('ssc_english_2', 12, 'ছোট রচনা', 'Short composition', true, 2027, 20)
on conflict (subject_code, chapter_no, syllabus_year) do update
  set title_bn = excluded.title_bn, title_en = excluded.title_en, exam_marks = excluded.exam_marks;

-- Official Inter-Education Boards timetable (published 24 Aug 2026).
create table if not exists public.exam_schedule (
  exam text not null check (exam ~ '^[a-z0-9_]{2,20}$'),
  paper_code text not null check (paper_code ~ '^[0-9/ ]{3,40}$'),
  title_bn text not null, title_en text not null,
  subject_code text references public.curriculum_subjects (code),
  exam_date date not null,
  starts_at time not null default '10:00',
  primary key (exam, paper_code)
);
alter table public.exam_schedule enable row level security;
drop policy if exists "anyone reads exam schedule" on public.exam_schedule;
create policy "anyone reads exam schedule" on public.exam_schedule for select to anon, authenticated using (true);
revoke insert, update, delete on public.exam_schedule from anon, authenticated;
grant select on public.exam_schedule to anon, authenticated;
insert into public.exam_schedule (exam, paper_code, title_bn, title_en, subject_code, exam_date) values
  ('ssc_2027', '101', 'বাংলা ১ম পত্র', 'Bangla 1st Paper', null, '2027-03-14'),
  ('ssc_2027', '102', 'বাংলা ২য় পত্র', 'Bangla 2nd Paper', null, '2027-03-16'),
  ('ssc_2027', '107', 'ইংরেজি ১ম পত্র', 'English 1st Paper', 'ssc_english_1', '2027-03-18'),
  ('ssc_2027', '108', 'ইংরেজি ২য় পত্র', 'English 2nd Paper', 'ssc_english_2', '2027-03-21'),
  ('ssc_2027', '154', 'তথ্য ও যোগাযোগ প্রযুক্তি', 'ICT', 'ssc_ict', '2027-03-22'),
  ('ssc_2027', '109', 'গণিত', 'Mathematics', 'ssc_math', '2027-03-25'),
  ('ssc_2027', '150', 'বাংলাদেশ ও বিশ্বপরিচয়', 'Bangladesh & Global Studies', 'ssc_bgs', '2027-03-28'),
  ('ssc_2027', '136', 'পদার্থবিজ্ঞান', 'Physics', 'ssc_physics', '2027-03-30'),
  ('ssc_2027', '137', 'রসায়ন', 'Chemistry', 'ssc_chemistry', '2027-04-04'),
  ('ssc_2027', '126', 'উচ্চতর গণিত', 'Higher Mathematics', 'ssc_higher_math', '2027-04-11'),
  ('ssc_2027', '138', 'জীববিজ্ঞান', 'Biology', 'ssc_biology', '2027-04-13'),
  ('ssc_2027', '111/112/113/114', 'ধর্ম ও নৈতিক শিক্ষা', 'Religion & Moral Education', null, '2027-04-15')
on conflict (exam, paper_code) do update set exam_date = excluded.exam_date;

-- ---------------------------------------------------------------------------
-- 8. Grammar practice course (offline bundle + server grading + review cards)
--    Questions are original, written to the SSC 2nd-paper item formats.
--    teacher_reviewed = false until a subject teacher signs them off.
-- ---------------------------------------------------------------------------
do $seed$
declare
  v_course uuid; v_lesson uuid; v_quiz uuid; v_q uuid;
  l jsonb; q jsonb; li int := 0; qi int;
  v_data jsonb := $json$
[
 {"slug":"right-form-of-verbs","title_bn":"রাইট ফর্ম অফ ভার্বস (১০ নম্বর)","title_en":"Right form of verbs","ch":3,
  "body":"## মূল নিয়ম\n\n- **Present indefinite**: অভ্যাস/চিরসত্য → he/she/it হলে verb + s/es. *The sun **rises** in the east.*\n- **Present perfect**: have/has + V3. *I **have finished** my work.*\n- **Past continuous**: was/were + V-ing, একটি কাজ চলাকালে অন্যটি ঘটলে। *He **was reading** when I came.*\n- **It is time / It is high time** + subject + **past**. *It is time we **started**.*\n- **Wish / if I** + **were** (অবাস্তব কল্পনা)। *If I **were** a bird, I would fly.*\n\n## পরীক্ষার কৌশল\n\n1. প্রথমে subject একবচন না বহুবচন দেখো।\n2. সময়-নির্দেশক শব্দ খোঁজো: every day, now, yesterday, already, since।\n3. বাক্যের অন্য verb-এর tense মেলাও।",
  "qs":[
   ["He ___ (go) to school every day.",["goes","go","going","gone"],"A","He (third person singular) + present indefinite → goes."],
   ["If I ___ (be) a bird, I would fly.",["am","was","were","be"],"C","অবাস্তব কল্পনায় সব subject-এর সঙ্গে were বসে।"],
   ["I have ___ (finish) my homework.",["finish","finished","finishing","finishes"],"B","have + past participle (V3) → have finished."],
   ["It is time we ___ (start) for the station.",["start","started","starting","will start"],"B","It is time + subject + past tense → started."],
   ["The sun ___ (rise) in the east.",["rise","rose","rises","rising"],"C","চিরসত্য → present indefinite, singular subject → rises."],
   ["He was ___ (read) a book when I came.",["read","reads","reading","to read"],"C","was + V-ing (past continuous) → was reading."]]},
 {"slug":"tag-questions","title_bn":"ট্যাগ প্রশ্ন (৫ নম্বর)","title_en":"Tag questions","ch":5,
  "body":"## মূল নিয়ম\n\n- হ্যাঁ-বোধক বাক্য → না-বোধক tag; না-বোধক বাক্য → হ্যাঁ-বোধক tag।\n- never, hardly, nobody, nothing থাকলে বাক্যটি না-বোধক ধরা হয়।\n- **I am** → *aren't I?*\n- **Let's** → *shall we?*\n- আদেশ/অনুরোধ (Imperative) → *will you?*\n- nobody/everybody/somebody → tag-এ **they**।\n\n## উদাহরণ\n\n*He is a student, **isn't he?***\n*They never tell a lie, **do they?***",
  "qs":[
   ["He is a student, ___?",["isn't he","is he","doesn't he","wasn't he"],"A","হ্যাঁ-বোধক বাক্য, auxiliary is → isn't he?"],
   ["They never tell a lie, ___?",["don't they","do they","did they","are they"],"B","never থাকায় বাক্যটি না-বোধক → হ্যাঁ-বোধক tag do they?"],
   ["Let's go for a walk, ___?",["will you","shall we","don't we","do we"],"B","Let's দিয়ে শুরু হলে tag হয় shall we?"],
   ["I am right, ___?",["am not I","isn't I","aren't I","don't I"],"C","I am-এর tag প্রচলিতভাবে aren't I?"],
   ["Nobody came, ___?",["did they","didn't they","came they","does he"],"A","Nobody না-বোধক, subject they → did they?"],
   ["Open the door, ___?",["shall we","will you","do you","are you"],"B","Imperative (অনুরোধ/আদেশ) → will you?"]]},
 {"slug":"prepositions","title_bn":"প্রিপজিশন (৫ নম্বর)","title_en":"Prepositions","ch":7,
  "body":"## বহুল ব্যবহৃত Appropriate Preposition\n\n| শব্দ | Preposition | উদাহরণ |\n|---|---|---|\n| good | at | good **at** English |\n| fond | of | fond **of** music |\n| die | of (রোগে) | died **of** cholera |\n| absent | from | absent **from** class |\n| born | in (সাল/মাস) | born **in** 2010 |\n\n## সময়ের নিয়ম\n\n- **in** + সাল/মাস/ঋতু, **on** + দিন/তারিখ, **at** + নির্দিষ্ট সময়।",
  "qs":[
   ["He is good ___ English.",["in","at","on","for"],"B","good at = কোনো বিষয়ে দক্ষ।"],
   ["She was born ___ 2010.",["on","at","in","by"],"C","সালের আগে in বসে।"],
   ["The book is ___ the table.",["on","at","into","of"],"A","কোনো কিছুর উপরিতলে থাকলে on।"],
   ["He died ___ cholera.",["from","of","with","by"],"B","রোগে মারা গেলে die of।"],
   ["I am fond ___ music.",["for","with","of","at"],"C","fond of = পছন্দ করা।"],
   ["He is absent ___ class today.",["in","at","of","from"],"D","absent from = অনুপস্থিত।"]]},
 {"slug":"connectors","title_bn":"কানেক্টর / লিংকিং ওয়ার্ডস (৫ নম্বর)","title_en":"Connectors","ch":8,
  "body":"## কাজ অনুযায়ী Connector\n\n- **বৈপরীত্য**: but, however, although/though, in spite of\n- **কারণ/ফল**: because, as, so, therefore\n- **শর্ত**: if, unless, otherwise\n- **যোগ**: and, moreover, besides, in addition\n\n## কৌশল\n\nদুই বাক্যের অর্থ পড়ে আগে সম্পর্কটা ঠিক করো (বিপরীত? কারণ? শর্ত?), তারপর connector বেছে নাও।",
  "qs":[
   ["He is poor, ___ he is honest.",["and","so","but","because"],"C","দরিদ্র কিন্তু সৎ — বৈপরীত্য → but।"],
   ["Work hard; ___, you will fail.",["therefore","otherwise","moreover","because"],"B","না করলে কী হবে — otherwise।"],
   ["___ it was raining, we went out.",["Because","So","Although","Unless"],"C","বৃষ্টি সত্ত্বেও বের হলাম — Although।"],
   ["He was ill. ___, he could not attend the class.",["However","Therefore","Although","Moreover"],"B","অসুস্থতার ফল → Therefore।"],
   ["You will not pass ___ you study hard.",["if","because","unless","though"],"C","unless = if not।"],
   ["___ studying, he plays football.",["Besides","Despite","Although","Unless"],"A","পড়ার পাশাপাশি — Besides + V-ing।"]]},
 {"slug":"changing-sentences","title_bn":"বাক্য পরিবর্তন (১০ নম্বর)","title_en":"Changing sentences","ch":4,
  "body":"## গুরুত্বপূর্ণ রূপান্তর\n\n- **Only/Alone (ব্যক্তি)** → Negative: *None but ...*\n- **Everybody ... (Assertive)** → Interrogative: *Who does not ...?*\n- **Simple → Complex**: adjective-কে relative clause বানাও। *a lame man → a man who was lame*\n- **Though/Although (Complex) → Simple**: *In spite of + V-ing*\n- **Being + ... (Simple) → Compound**: *... and so ...*\n- **What a/How (Exclamatory) → Assertive**: *very* যোগ করো।\n\n## মনে রাখো\n\nরূপান্তরে বাক্যের **অর্থ ও tense** অপরিবর্তিত থাকবে।",
  "qs":[
   ["Interrogative: Everybody loves flowers.",["Who loves flowers?","Who does not love flowers?","Who do not love flowers?","Whom does love flowers?"],"B","Everybody → Who does not ...? (অর্থ অপরিবর্তিত থাকে)।"],
   ["Negative: Only Rahim can do this.",["Rahim cannot do this.","Nobody can do this.","None but Rahim can do this.","Not only Rahim can do this."],"C","Only (ব্যক্তি) → None but।"],
   ["Complex: I saw a lame man.",["I saw a man who was lame.","I saw a man and he was lame.","A lame man saw me.","I saw a lame man who."],"A","Adjective → relative clause (who was lame)।"],
   ["Simple: Though he is poor, he is honest.",["He is poor but honest.","In spite of being poor, he is honest.","He is poor and honest.","Being poor, he is not honest."],"B","Though → In spite of + being।"],
   ["Assertive: What a beautiful bird it is!",["It is a very beautiful bird.","It is not a beautiful bird.","Is it a beautiful bird?","It was a beautiful bird."],"A","What a → It is a very ...।"],
   ["Compound: Being ill, he could not come.",["As he was ill, he could not come.","He was ill and so he could not come.","He was ill, he could not come.","Being ill and he could not come."],"B","Being → and so (compound)। As দিয়ে বাক্যটি complex হয়।"]]},
 {"slug":"suffix-prefix","title_bn":"সাফিক্স ও প্রিফিক্স (৫ নম্বর)","title_en":"Suffixes and prefixes","ch":6,
  "body":"## কৌশল\n\n1. শূন্যস্থানে কোন **part of speech** লাগবে দেখো (noun/adjective/verb/adverb)।\n2. অর্থ উল্টো লাগলে prefix: **un-, im-, in-, dis-**।\n3. Verb বানাতে **en-** (enlarge, enrich), noun বানাতে **-ness, -ence, -ment, -er**।\n\n## উদাহরণ\n\n*care → careful/careless*, *possible → impossible*, *independent → independence*",
  "qs":[
   ["He always drives slowly. He is a ___ (care) driver.",["careless","careful","caring","cared"],"B","ধীরে চালায় → সাবধানী → careful।"],
   ["It is ___ (possible) to swim across the ocean.",["possibly","possibility","impossible","possibled"],"C","সাগর সাঁতরে পার হওয়া অসম্ভব → impossible।"],
   ["Education is the ___ (back) of a nation.",["backward","backbone","backing","backer"],"B","শিক্ষা জাতির মেরুদণ্ড → backbone।"],
   ["We should respect our ___ (teach).",["teachers","teaching","teachable","teached"],"A","our-এর পর noun লাগবে → teachers।"],
   ["Bangladesh got ___ (independent) in 1971.",["independently","dependent","independents","independence"],"D","got-এর পর noun → independence।"],
   ["Please ___ (large) the photo.",["largely","enlarge","largest","largeness"],"B","Please-এর পর verb লাগবে → en- + large = enlarge।"]]}
]
$json$::jsonb;
begin
  insert into public.courses (slug, title_bn, title_en, subject, subject_code, grade_level, description, status)
  values ('dibashala-ssc-english-2nd', 'dibashala: SSC ২০২৭ ইংরেজি ২য় পত্র গ্রামার',
          'dibashala: SSC 2027 English 2nd Paper Grammar', 'ইংরেজি', 'ssc_english_2', 10,
          'SSC ২০২৭ প্রশ্নকাঠামো অনুযায়ী গ্রামার — অফলাইনে পড়ো, কুইজ দাও, ভুলগুলো রিভিশনে ফিরে আসবে।', 'published')
  on conflict (slug) do update set title_bn = excluded.title_bn, title_en = excluded.title_en, status = 'published'
  returning id into v_course;

  for l in select * from jsonb_array_elements(v_data) loop
    li := li + 1;
    insert into public.lessons (course_id, slug, title_bn, title_en, body_markdown, sort_order, status, chapter_id, estimated_minutes)
    values (v_course, l ->> 'slug', l ->> 'title_bn', l ->> 'title_en', l ->> 'body', li, 'published',
            (select id from public.curriculum_chapters where subject_code = 'ssc_english_2'
               and syllabus_year = 2027 and chapter_no = (l ->> 'ch')::int), 15)
    on conflict (course_id, slug) do update set body_markdown = excluded.body_markdown, title_bn = excluded.title_bn
    returning id into v_lesson;

    if exists (select 1 from public.quizzes where lesson_id = v_lesson) then continue; end if;  -- idempotent re-run
    insert into public.quizzes (course_id, lesson_id, title_bn, title_en, pass_percent, status)
    values (v_course, v_lesson, 'dibashala — ' || (l ->> 'title_en'), l ->> 'title_en', 60, 'published')
    returning id into v_quiz;

    qi := 0;
    for q in select * from jsonb_array_elements(l -> 'qs') loop
      qi := qi + 1;
      insert into public.quiz_questions (quiz_id, prompt_bn, prompt_en, options, sort_order)
      values (v_quiz, q ->> 0, q ->> 0,
              jsonb_build_array(
                jsonb_build_object('id', 'A', 'text_bn', q -> 1 ->> 0),
                jsonb_build_object('id', 'B', 'text_bn', q -> 1 ->> 1),
                jsonb_build_object('id', 'C', 'text_bn', q -> 1 ->> 2),
                jsonb_build_object('id', 'D', 'text_bn', q -> 1 ->> 3)), qi)
      returning id into v_q;
      insert into public.quiz_question_keys (question_id, correct_option_id, explanation_bn, teacher_reviewed)
      values (v_q, q ->> 2, q ->> 3, false);
    end loop;
  end loop;
end $seed$;
