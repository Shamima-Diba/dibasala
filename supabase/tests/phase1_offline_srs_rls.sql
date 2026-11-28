-- =============================================================================
-- Phase 1 database acceptance tests (run against a real Supabase database).
--
-- Everything runs inside ONE transaction that is rolled back at the end, so
-- the fixtures (two throwaway auth users) and all their effects disappear.
-- Each check raises an exception on failure; the final SELECT only returns
-- 'ALL PHASE 1 CHECKS PASSED' if every assertion held.
--
-- Run:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/phase1_offline_srs_rls.sql
-- =============================================================================
begin;

-- ---------- fixtures (as postgres) ------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'qa-a@dibasala.invalid', '', now(), '{}', now(), now()),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'qa-b@dibasala.invalid', '', now(), '{}', now(), now());

-- Stash quiz ids / correct and wrong answer maps in transaction-local GUCs so
-- the impersonated roles (which cannot read answer keys) can use them.
select set_config('qa.quiz1', q.id::text, true)
from public.quizzes q join public.courses c on c.id = q.course_id
where c.slug = 'force-and-motion' and q.title_bn = 'SSC পদার্থবিজ্ঞান — ভৌত রাশি ও পরিমাপ';

select set_config('qa.correct', (select jsonb_object_agg(qq.id::text, k.correct_option_id)
  from public.quiz_questions qq join public.quiz_question_keys k on k.question_id = qq.id
  where qq.quiz_id = current_setting('qa.quiz1')::uuid)::text, true);

-- Wrong answers for the first 3 questions, correct for the rest.
select set_config('qa.mixed', (select jsonb_object_agg(x.id::text,
    case when x.rn <= 3 then (select o ->> 'id' from jsonb_array_elements(x.options) o where o ->> 'id' <> x.correct_option_id limit 1)
         else x.correct_option_id end)
  from (select qq.id, qq.options, k.correct_option_id, row_number() over (order by qq.sort_order) rn
          from public.quiz_questions qq join public.quiz_question_keys k on k.question_id = qq.id
         where qq.quiz_id = current_setting('qa.quiz1')::uuid) x)::text, true);

select set_config('qa.first_wrong_q', (select qq.id::text from public.quiz_questions qq
  where qq.quiz_id = current_setting('qa.quiz1')::uuid order by qq.sort_order limit 1), true);
select set_config('qa.first_wrong_key', (select k.correct_option_id from public.quiz_question_keys k
  where k.question_id = current_setting('qa.first_wrong_q')::uuid), true);
select set_config('qa.last_q', (select qq.id::text from public.quiz_questions qq
  where qq.quiz_id = current_setting('qa.quiz1')::uuid order by qq.sort_order desc limit 1), true);
select set_config('qa.lesson1', (select l.id::text from public.lessons l join public.courses c on c.id = l.course_id
  where c.slug = 'force-and-motion' and l.slug = 'ssc-physics-chapter-1-physical-quantities'), true);

-- ---------- T1: anonymous visitor ----------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $t1$
declare b jsonb; n int;
begin
  select count(*) into n from public.curriculum_chapters where subject_code = 'ssc_physics';
  if n <> 14 then raise exception 'T1 anon should read 14 physics chapters, got %', n; end if;
  b := public.get_course_bundle('force-and-motion');
  if b is null or jsonb_array_length(b -> 'lessons') < 3 or jsonb_array_length(b -> 'quizzes') <> 3 then
    raise exception 'T1 bundle incomplete: %', left(b::text, 200);
  end if;
  if b::text like '%correct_option_id%' or b::text like '%explanation_bn%' then
    raise exception 'T1 SECURITY: bundle leaks answer keys';
  end if;
  if (select count(*) from public.get_bundle_versions()) < 1 then raise exception 'T1 no bundle versions'; end if;
  begin
    perform public.submit_quiz_attempt_v2(current_setting('qa.quiz1')::uuid, '{}'::jsonb, null, 'online');
    raise exception 'T1 SECURITY: anon executed submit_quiz_attempt_v2';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.quiz_question_keys limit 1;
    raise exception 'T1 SECURITY: anon read quiz_question_keys';
  exception when insufficient_privilege then null;
  end;
end;
$t1$;
reset role;

-- ---------- T2..T7: learner A ---------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
do $ta$
declare
  r1 jsonb; r2 jsonb; r3 jsonb; n int; due record; rv jsonb; p jsonb; s jsonb;
  client_id uuid := 'c0000000-0000-4000-8000-0000000000c1';
begin
  -- T2 mixed attempt via offline replay path, then exact replay
  r1 := public.submit_quiz_attempt_v2(current_setting('qa.quiz1')::uuid, current_setting('qa.mixed')::jsonb, client_id, 'offline_sync');
  if (r1 ->> 'replayed')::boolean then raise exception 'T2 first submission marked replayed'; end if;
  if (r1 ->> 'correct_count')::int <> (r1 ->> 'total_count')::int - 3 then
    raise exception 'T2 expected exactly 3 wrong answers, got %', r1 ->> 'correct_count';
  end if;
  if jsonb_array_length(r1 -> 'review') <> (r1 ->> 'total_count')::int then raise exception 'T2 review length mismatch'; end if;
  r2 := public.submit_quiz_attempt_v2(current_setting('qa.quiz1')::uuid, current_setting('qa.mixed')::jsonb, client_id, 'offline_sync');
  if not (r2 ->> 'replayed')::boolean or r2 ->> 'attempt_id' <> r1 ->> 'attempt_id' or (r2 ->> 'xp_awarded')::int <> 0 then
    raise exception 'T2 replay not idempotent: %', left(r2::text, 200);
  end if;
  select count(*) into n from public.quiz_attempts where client_attempt_id = client_id;
  if n <> 1 then raise exception 'T2 expected 1 stored attempt, got %', n; end if;
  if (select source from public.quiz_attempts where id = (r1 ->> 'attempt_id')::uuid) <> 'offline_sync' then
    raise exception 'T2 source not recorded';
  end if;

  -- T3 the 3 wrong answers became due review cards (box 1)
  select count(*) into n from public.get_due_reviews(50);
  if n <> 3 then raise exception 'T3 expected 3 due cards, got %', n; end if;
  if exists (select 1 from public.get_due_reviews(50) d where d.box <> 1) then raise exception 'T3 new cards must start in box 1'; end if;

  -- T3b correct review answer promotes to box 2 due in ~1 day; a second answer is rejected (not due)
  rv := public.answer_review(current_setting('qa.first_wrong_q')::uuid, current_setting('qa.first_wrong_key'));
  if not (rv ->> 'is_correct')::boolean or (rv ->> 'box')::int <> 2 then raise exception 'T3b promotion failed: %', rv; end if;
  if (rv ->> 'next_due_at')::timestamptz < now() + interval '23 hours' then raise exception 'T3b wrong interval: %', rv ->> 'next_due_at'; end if;
  begin
    perform public.answer_review(current_setting('qa.first_wrong_q')::uuid, current_setting('qa.first_wrong_key'));
    raise exception 'T3b answered a card that is not due';
  exception when sqlstate 'P0001' then null;
  end;
  select count(*) into n from public.get_due_reviews(50);
  if n <> 2 then raise exception 'T3b expected 2 due cards after review, got %', n; end if;

  -- T4 no answer-key oracle: a question the learner has no card for is refused
  begin
    perform public.answer_review(current_setting('qa.last_q')::uuid, 'A');
    raise exception 'T4 SECURITY: answer_review graded a question without a card';
  exception when sqlstate 'P0002' then null;
  end;

  -- T5 direct writes to review_cards / quiz_attempts are blocked
  begin
    insert into public.review_cards (user_id, question_id, box) values ((select auth.uid()), current_setting('qa.last_q')::uuid, 6);
    raise exception 'T5 SECURITY: learner inserted a review card directly';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.quiz_attempts (user_id, quiz_id, correct_count, total_count, score_percent, passed, answers)
    values ((select auth.uid()), current_setting('qa.quiz1')::uuid, 99, 99, 100, true, '{}');
    raise exception 'T5 SECURITY: learner forged a quiz attempt';
  exception when insufficient_privilege then null;
  end;

  -- T6 validation: unknown question ids are rejected
  begin
    perform public.submit_quiz_attempt_v2(current_setting('qa.quiz1')::uuid, '{"00000000-0000-0000-0000-000000000000":"A"}'::jsonb, null, 'online');
    raise exception 'T6 accepted an unknown question id';
  exception when sqlstate '22023' then null;
  end;

  -- T6b full-score attempt through the legacy v1 RPC awards quiz XP exactly once
  r3 := public.submit_quiz_attempt(current_setting('qa.quiz1')::uuid, current_setting('qa.correct')::jsonb);
  -- quiz XP (30) is granted once per quiz: either by the first passing attempt in T2 or here.
  if (r3 ->> 'score_percent')::int <> 100 or not (r3 ->> 'passed')::boolean
     or (r3 ->> 'xp_awarded')::int + (r1 ->> 'xp_awarded')::int <> 30 then
    raise exception 'T6b v1 full score / XP wrong: r1.xp=% r3=%', r1 ->> 'xp_awarded', left(r3::text, 200);
  end if;
  if (r1 ->> 'passed')::boolean and (r1 ->> 'xp_awarded')::int <> 30 then raise exception 'T6b first pass did not award XP'; end if;
  r3 := public.submit_quiz_attempt(current_setting('qa.quiz1')::uuid, current_setting('qa.correct')::jsonb);
  if (r3 ->> 'xp_awarded')::int <> 0 then raise exception 'T6b quiz XP awarded twice'; end if;

  -- T7 server-side lesson completion is idempotent and computes percent
  p := public.complete_lesson(current_setting('qa.lesson1')::uuid, 300);
  if (p ->> 'completed_lessons')::int <> 1 or (p ->> 'progress_percent')::int <> round(100.0 / (p ->> 'total_lessons')::int) then
    raise exception 'T7 wrong progress: %', p;
  end if;
  p := public.complete_lesson(current_setting('qa.lesson1')::uuid, 9999999);
  if (p ->> 'completed_lessons')::int <> 1 then raise exception 'T7 not idempotent: %', p; end if;
  if (select seconds_spent from public.lesson_progress where lesson_id = current_setting('qa.lesson1')::uuid) > 4 * 3600 then
    raise exception 'T7 seconds_spent not clamped';
  end if;
  select count(*) into n from public.xp_events where source_type = 'lesson_completed';
  if n <> 1 then raise exception 'T7 expected 1 lesson XP event, got %', n; end if;

  s := public.my_learning_summary();
  if (s ->> 'xp')::int <> 40 or (s ->> 'due_reviews')::int < 0 or (s ->> 'total_review_cards')::int <> 3 or (s ->> 'current_streak')::int <> 1 then
    raise exception 'T7 summary wrong: %', s;
  end if;
end;
$ta$;
reset role;

-- ---------- T8: learner B is isolated from learner A ---------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
do $tb$
declare n int;
begin
  select count(*) into n from public.review_cards;      if n <> 0 then raise exception 'T8 RLS: B sees % review cards', n; end if;
  select count(*) into n from public.quiz_attempts;     if n <> 0 then raise exception 'T8 RLS: B sees % attempts', n; end if;
  select count(*) into n from public.get_due_reviews(50); if n <> 0 then raise exception 'T8 RLS: B sees A due reviews'; end if;
  select count(*) into n from public.lesson_progress;   if n <> 0 then raise exception 'T8 RLS: B sees A lesson progress'; end if;
  -- B replaying A's client attempt id must create B's own attempt, never return A's
  if (public.submit_quiz_attempt_v2(current_setting('qa.quiz1')::uuid, current_setting('qa.mixed')::jsonb,
        'c0000000-0000-4000-8000-0000000000c1', 'offline_sync') ->> 'replayed')::boolean then
    raise exception 'T8 SECURITY: B received A''s attempt through client id collision';
  end if;
end;
$tb$;
reset role;

select 'ALL PHASE 1 CHECKS PASSED' as result;
rollback;
