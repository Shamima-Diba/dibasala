-- =============================================================================
-- dibashala acceptance tests: tokens, research gating, AI budgets, speaking XP.
-- Runs in ONE transaction that is rolled back; requires the 20261129100000
-- migration. Every check raises on failure; the final SELECT only returns
-- 'ALL DIBASHALA CHECKS PASSED' if all held.
-- Run: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/dibashala_tokens_research.sql
-- =============================================================================
begin;

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('a1000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'qa-tok-a@dibasala.invalid', '', now(), '{}', now(), now()),
  ('b1000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'qa-tok-b@dibasala.invalid', '', now(), '{}', now(), now());

-- ---------- T1: minting from server XP + daily cap (as postgres) -------------
do $t1$
declare b int;
begin
  perform private.award_xp('a1000000-0000-4000-8000-00000000000a', 'lesson_completed', gen_random_uuid(), 10);
  select coalesce(sum(delta),0) into b from public.token_ledger where user_id = 'a1000000-0000-4000-8000-00000000000a';
  if b <> 2 then raise exception 'T1 lesson 10 XP should mint 2 tokens, got %', b; end if;
  perform private.award_xp('a1000000-0000-4000-8000-00000000000a', 'quiz_passed', gen_random_uuid(), 30);
  select coalesce(sum(delta),0) into b from public.token_ledger where user_id = 'a1000000-0000-4000-8000-00000000000a';
  if b <> 8 then raise exception 'T1 quiz 30 XP should add 6 (total 8), got %', b; end if;
  for i in 1..10 loop
    perform private.award_xp('a1000000-0000-4000-8000-00000000000a', 'quiz_passed', gen_random_uuid(), 30);
  end loop;
  select coalesce(sum(delta),0) into b from public.token_ledger where user_id = 'a1000000-0000-4000-8000-00000000000a';
  if b <> 30 then raise exception 'T1 daily cap must hold total at 30, got %', b; end if;
  raise notice 'T1 ok: mint 2/6, daily cap 30';
end $t1$;

-- ---------- T2: learner A wallet, forged writes, spending --------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
do $t2$
declare w jsonb; r jsonb; st text;
begin
  w := public.my_token_wallet();
  if (w->>'balance')::int <> 30 or w->>'tier' <> 'starter' or (w->>'research_cost')::int <> 15 or (w->>'research_left_today')::int <> 5 then
    raise exception 'T2 wallet wrong: %', w; end if;

  begin insert into public.token_ledger (user_id, delta, reason, ref_id) values (auth.uid(), 999, 'earn', gen_random_uuid());
        raise exception 'T2 SECURITY: forged ledger insert succeeded';
  exception when insufficient_privilege then null; end;
  begin update public.token_ledger set delta = 999 where user_id = auth.uid();
        raise exception 'T2 SECURITY: ledger update allowed';
  exception when insufficient_privilege then null; end;
  begin insert into public.xp_events (user_id, source_type, source_id, amount) values (auth.uid(), 'quiz_passed', gen_random_uuid(), 500);
        raise exception 'T2 SECURITY: forged xp insert succeeded';
  exception when insufficient_privilege then null; end;
  begin perform public.finish_research(gen_random_uuid(), false, null, '[]');
        raise exception 'T2 SECURITY: learner can call finish_research';
  exception when insufficient_privilege then null; end;
  begin perform public.consume_ai_budget('research');
        raise exception 'T2 research bucket must not be consumable directly';
  exception when sqlstate '22023' then null; end;
  begin perform public.begin_research('short');
        raise exception 'T2 short query accepted';
  exception when sqlstate '22023' then null; end;

  r := public.begin_research('Explain the causes of the 1952 Language Movement');
  if (r->>'balance')::int <> 15 or (r->>'cost')::int <> 15 then raise exception 'T2 first spend wrong: %', r; end if;
  perform set_config('qa.req1', r->>'request_id', true);
  r := public.begin_research('How does photosynthesis convert light into energy?');
  if (r->>'balance')::int <> 0 then raise exception 'T2 second spend wrong: %', r; end if;
  perform set_config('qa.req2', r->>'request_id', true);
  begin perform public.begin_research('A third query that I cannot afford');
        raise exception 'T2 spent below zero';
  exception when sqlstate 'P0001' then
    get stacked diagnostics st = message_text;
    if st <> 'insufficient_tokens' then raise exception 'T2 wrong refusal: %', st; end if;
  end;
  if public.my_token_wallet()->>'balance' <> '0' then raise exception 'T2 refusal must not change balance'; end if;
  if (select count(*) from public.research_requests) <> 2 then raise exception 'T2 A should see 2 requests'; end if;
  raise notice 'T2 ok: wallet, forged writes denied, spend + insufficient_tokens';
end $t2$;

-- ---------- T3: service role settles: success, failure refund, idempotency ---
reset role;
set local role service_role;
do $t3$
declare b int;
begin
  perform public.finish_research(current_setting('qa.req1')::uuid, true, 'Answer with [1] citation', '[{"uri":"https://example.org","title":"x"}]');
  perform public.finish_research(current_setting('qa.req2')::uuid, false, null, '[]');
  perform public.finish_research(current_setting('qa.req2')::uuid, false, null, '[]');   -- duplicate
  perform public.finish_research(current_setting('qa.req1')::uuid, false, null, '[]');   -- late failure after success
  select coalesce(sum(delta),0) into b from public.token_ledger where user_id = 'a1000000-0000-4000-8000-00000000000a';
  if b <> 15 then raise exception 'T3 exactly one refund expected (balance 15), got %', b; end if;
  if (select status from public.research_requests where id = current_setting('qa.req1')::uuid) <> 'done' then
    raise exception 'T3 success must stay done'; end if;
  raise notice 'T3 ok: refund once, success immutable';
end $t3$;

-- ---------- T4: stale reservation auto-refund ---------------------------------
reset role;
insert into public.research_requests (id, user_id, query, cost, created_at)
values ('c1000000-0000-4000-8000-00000000000c', 'a1000000-0000-4000-8000-00000000000a', 'stale pending request', 15, now() - interval '10 minutes');
insert into public.token_ledger (user_id, delta, reason, ref_id)
values ('a1000000-0000-4000-8000-00000000000a', -15, 'spend_research', 'c1000000-0000-4000-8000-00000000000c');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
do $t4$
declare r jsonb;
begin
  r := public.begin_research('Stale reservation should be refunded first');
  if (r->>'balance')::int <> 0 then raise exception 'T4 expected refund then spend (0), got %', r; end if;
  if (select status from public.research_requests where id = 'c1000000-0000-4000-8000-00000000000c') <> 'failed' then
    raise exception 'T4 stale request not failed'; end if;
  raise notice 'T4 ok: stale reservations refunded';
end $t4$;

-- ---------- T5: cross-user isolation + speaking XP rules (learner B) --------
reset role;
set local role service_role;
select set_config('qa.convA', public.append_ai_exchange_v2('a1000000-0000-4000-8000-00000000000a', null, 'speaking', 'market', 'Hello', 'Hi there!')::text, true);
select set_config('qa.convB', public.append_ai_exchange_v2('b1000000-0000-4000-8000-00000000000b', null, 'speaking', 'market', 'Hello', 'Hi!')::text, true);
do $t5s$
begin
  perform public.append_ai_exchange_v2('b1000000-0000-4000-8000-00000000000b', current_setting('qa.convB')::uuid, 'speaking', 'market', 'I want rice', 'How much?');
  perform public.append_ai_exchange_v2('b1000000-0000-4000-8000-00000000000b', current_setting('qa.convB')::uuid, 'speaking', 'market', 'Two kilo', 'Sure.');
  begin
    perform public.append_ai_exchange_v2('b1000000-0000-4000-8000-00000000000b', current_setting('qa.convA')::uuid, 'speaking', 'market', 'hijack', 'x');
    raise exception 'T5 SECURITY: wrote into another user conversation';
  exception when sqlstate 'P0002' then null; end;
end $t5s$;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
do $t5$
declare r jsonb; st text;
begin
  if (select count(*) from public.token_ledger) <> 0 or (select count(*) from public.research_requests) <> 0
     or (select count(*) from public.ai_conversations where id = current_setting('qa.convA')::uuid) <> 0 then
    raise exception 'T5 SECURITY: B sees A data'; end if;
  begin perform public.complete_speaking_session(current_setting('qa.convA')::uuid);
        raise exception 'T5 SECURITY: B completed A session';
  exception when sqlstate 'P0002' then null; end;
  r := public.complete_speaking_session(current_setting('qa.convB')::uuid);
  if r->>'reason' <> 'need_4_turns' or (r->>'xp_awarded')::int <> 0 then raise exception 'T5 3 turns must not award: %', r; end if;
  begin perform public.begin_research('B has no tokens yet for this');
        raise exception 'T5 B researched without tokens';
  exception when sqlstate 'P0001' then null; end;
end $t5$;

reset role;
set local role service_role;
select public.append_ai_exchange_v2('b1000000-0000-4000-8000-00000000000b', current_setting('qa.convB')::uuid, 'speaking', 'market', 'Thank you', 'Welcome!');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
do $t5b$
declare r jsonb;
begin
  r := public.complete_speaking_session(current_setting('qa.convB')::uuid);
  if (r->>'xp_awarded')::int <> 10 or (r->>'tokens_awarded')::int <> 2 then raise exception 'T5 4 turns should award 10 XP / 2 tokens: %', r; end if;
  r := public.complete_speaking_session(current_setting('qa.convB')::uuid);
  if (r->>'xp_awarded')::int <> 0 or r->>'reason' <> 'already_awarded' then raise exception 'T5 double award: %', r; end if;
  if (public.my_token_wallet()->>'balance')::int <> 2 then raise exception 'T5 B balance should be 2'; end if;
  raise notice 'T5 ok: isolation, 4-turn rule, idempotent award';
end $t5b$;

-- ---------- T6: speaking daily cap (3 sessions) -----------------------------
reset role;
do $t6$
declare c uuid; r jsonb;
begin
  for s in 1..3 loop
    c := public.append_ai_exchange_v2('b1000000-0000-4000-8000-00000000000b', null, 'speaking', 'school', 'a', 'b');
    for t in 1..3 loop perform public.append_ai_exchange_v2('b1000000-0000-4000-8000-00000000000b', c, 'speaking', 'school', 'a', 'b'); end loop;
    perform set_config('qa.s' || s, c::text, true);
  end loop;
end $t6$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
do $t6b$
declare r jsonb;
begin
  r := public.complete_speaking_session(current_setting('qa.s1')::uuid);
  if (r->>'xp_awarded')::int <> 10 then raise exception 'T6 2nd session: %', r; end if;
  r := public.complete_speaking_session(current_setting('qa.s2')::uuid);
  if (r->>'xp_awarded')::int <> 10 then raise exception 'T6 3rd session: %', r; end if;
  r := public.complete_speaking_session(current_setting('qa.s3')::uuid);
  if r->>'reason' <> 'daily_cap' then raise exception 'T6 4th session must hit cap: %', r; end if;
  raise notice 'T6 ok: 3 rewarded sessions/day';
end $t6b$;

-- ---------- T7: per-user and global AI budgets ------------------------------
reset role;
update public.ai_limits set per_user_daily = 2 where bucket = 'ask';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b1000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
do $t7$
declare st text; n int;
begin
  if public.consume_ai_budget('ask') <> 1 then raise exception 'T7 remaining should be 1'; end if;
  perform public.consume_ai_budget('ask');
  begin perform public.consume_ai_budget('ask'); raise exception 'T7 user limit not enforced';
  exception when sqlstate 'P0001' then get stacked diagnostics st = message_text;
    if st <> 'user_limit' then raise exception 'T7 wrong error %', st; end if; end;
  select request_count into n from public.ai_usage_buckets where bucket = 'ask';
  if n <> 2 then raise exception 'T7 refused call must not count, got %', n; end if;
  begin perform count(*) from public.ai_usage_global; raise exception 'T7 global usage readable';
  exception when insufficient_privilege then null; end;
end $t7$;
reset role;
update public.ai_limits set global_daily = 0 where bucket = 'speaking';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
do $t7b$
declare st text;
begin
  begin perform public.consume_ai_budget('speaking'); raise exception 'T7 global limit not enforced';
  exception when sqlstate 'P0001' then get stacked diagnostics st = message_text;
    if st <> 'global_limit' then raise exception 'T7 wrong global error %', st; end if; end;
  raise notice 'T7 ok: user + global budgets, refusals free';
end $t7b$;

-- ---------- T8: anon + content ----------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $t8$
declare b jsonb;
begin
  begin perform public.my_token_wallet(); raise exception 'T8 anon wallet';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.exam_schedule where exam = 'ssc_2027') < 12 then raise exception 'T8 schedule missing'; end if;
  if (select sum(exam_marks) from public.curriculum_chapters where subject_code = 'ssc_english_1' and syllabus_year = 2027) <> 100
     or (select sum(exam_marks) from public.curriculum_chapters where subject_code = 'ssc_english_2' and syllabus_year = 2027) <> 100 then
    raise exception 'T8 English blueprints must total 100 marks each'; end if;
  b := public.get_course_bundle('dibashala-ssc-english-2nd');
  if jsonb_array_length(b->'lessons') <> 6 or jsonb_array_length(b->'quizzes') <> 6 then raise exception 'T8 bundle: %', left(b::text, 200); end if;
  if b::text like '%correct_option_id%' then raise exception 'T8 SECURITY: answer keys leaked'; end if;
  if (select count(*) from public.subscription_plans where active) <> 0 then raise exception 'T8 paid plan still active'; end if;
  raise notice 'T8 ok: anon blocked, SSC 2027 content, no paid plans';
end $t8$;

reset role;
select 'ALL DIBASHALA CHECKS PASSED' as result;
rollback;
