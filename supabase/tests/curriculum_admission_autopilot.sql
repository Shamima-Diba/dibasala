-- Validation suite for 20261129200000_unified_curriculum_research_admission_autopilot.sql
-- Run inside BEGIN ... ROLLBACK after the migration (CI dry-run and pre-merge).
-- Any failed assertion raises and aborts the transaction.

create temp table t_ctx (k text primary key, v text);
grant all on t_ctx to public;

-- Throwaway users (rolled back). The handle_new_user trigger creates profiles.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
       extensions.crypt('x-test-only', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now()
  from (values ('aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'qa-a@test.invalid'),
               ('aaaaaaaa-0000-4000-8000-000000000002'::uuid, 'qa-b@test.invalid'),
               ('aaaaaaaa-0000-4000-8000-000000000003'::uuid, 'qa-c@test.invalid')) u(id, email);

-- 1. Curriculum ----------------------------------------------------------------
do $$
declare r record;
begin
  for r in select * from (values ('ssc_physics', 14), ('ssc_chemistry', 12), ('ssc_biology', 14), ('ssc_math', 17),
                                 ('ssc_higher_math', 14), ('ssc_ict', 6), ('ssc_bgs', 15)) v(s, n)
  loop
    if (select count(*) from public.curriculum_chapters where subject_code = r.s and syllabus_year = 2027) <> r.n
       or (select max(chapter_no) from public.curriculum_chapters where subject_code = r.s and syllabus_year = 2027) <> r.n
    then raise exception 'FAIL curriculum %: expected contiguous 1..%', r.s, r.n; end if;
  end loop;
  if (select title_en from public.curriculum_chapters where subject_code = 'ssc_physics' and syllabus_year = 2027 and chapter_no = 13)
     <> 'Radioactivity and Electronics' then raise exception 'FAIL physics ch13 title'; end if;
  if (select review_note from public.curriculum_chapters where subject_code = 'ssc_physics' and syllabus_year = 2027 and chapter_no = 14) is null
    then raise exception 'FAIL physics ch14 review flag'; end if;
  -- 2026 rows untouched
  if (select title_en from public.curriculum_chapters where subject_code = 'ssc_physics' and syllabus_year = 2026 and chapter_no = 13)
     <> 'Modern Physics and Electronics' then raise exception 'FAIL 2026 row modified'; end if;
  if exists (select 1 from public.chapter_global_links l where not exists (
       select 1 from public.curriculum_chapters c where c.subject_code = l.subject_code and c.chapter_no = l.chapter_no and c.syllabus_year = 2027))
    then raise exception 'FAIL link points at a missing chapter'; end if;
  if (select count(*) from public.chapter_global_links) < 100 then raise exception 'FAIL link seed count'; end if;
  if (select count(*) from public.free_resources) <> 17 then raise exception 'FAIL free_resources count'; end if;
end $$;

-- 2. Question bank: every key re-checked against an independent answer list --
do $$
declare v_bad text;
begin
  select string_agg(e.k, ', ') into v_bad
    from (values
      ('phy-01','25 m'),('phy-02','J/s'),('phy-03','2×10⁸ m/s'),('phy-04','3 Ω'),('phy-05','98 J'),('phy-06','1/8'),('phy-07','200 m/s'),
      ('chem-01','2'),('chem-02','2'),('chem-03','1s² 2s² 2p⁶ 3s¹'),('chem-04','Ar (আর্গন)'),('chem-05','আয়নিক বন্ধন'),('chem-06','6.022×10²³'),('chem-07','+7'),
      ('bio-01','মাইটোকন্ড্রিয়া'),('bio-02','46'),('bio-03','ক্লোরোপ্লাস্ট'),('bio-04','O'),('bio-05','অগ্ন্যাশয়'),('bio-06','চারটি হ্যাপ্লয়েড কোষ'),('bio-07','নেফ্রন'),
      ('math-01','5'),('math-02','5'),('math-03','5'),('math-04','1/2'),('math-05','6'),('math-06','1/6'),('math-07','3'),
      ('eng-01','plentiful'),('eng-02','modern'),('eng-03','since'),('eng-04','were'),('eng-05','A letter is written by her.'),('eng-06','Accommodation'),('eng-07','take care of'),
      ('gk-01','২১ ফেব্রুয়ারি'),('gk-02','২৬ মার্চ'),('gk-03','১৬ ডিসেম্বর'),('gk-04','সুন্দরবন'),('gk-05','টাকা'),('gk-06','১৯৭৪'),('gk-07','২০২২')
    ) e(k, answer)
    left join public.admission_questions q on q.seed_key = e.k
    left join public.admission_question_keys k on k.question_id = q.id
   where q.id is null or k.question_id is null or q.options->>k.correct_index <> e.answer;
  if v_bad is not null then raise exception 'FAIL answer key mismatch: %', v_bad; end if;
  if (select count(*) from public.admission_questions where origin = 'seed') <> 42 then raise exception 'FAIL seed count'; end if;
  if exists (select 1 from public.admission_questions q
              where (select count(distinct lower(o)) from jsonb_array_elements_text(q.options) o) <> 4)
    then raise exception 'FAIL duplicate options'; end if;
  if exists (select 1 from (select correct_index, count(*) n from public.admission_question_keys group by 1) x where n < 8)
     or (select count(distinct correct_index) from public.admission_question_keys) <> 4
    then raise exception 'FAIL answer positions unbalanced'; end if;
end $$;

-- 3. Anonymous visitors: public facts only -----------------------------------
do $$
declare v_ok boolean;
begin
  execute 'set local role anon';
  perform public.system_health();
  perform 1 from public.admission_exams limit 1;
  perform 1 from public.chapter_global_links limit 1;
  perform 1 from public.free_resources limit 1;
  begin perform 1 from public.admission_question_keys limit 1; raise exception 'FAIL anon read keys';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.admission_questions limit 1; raise exception 'FAIL anon read bank';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.app_runtime_config limit 1; raise exception 'FAIL anon read config';
  exception when insufficient_privilege then null; end;
  begin perform public.autopilot_verify_key('x'); raise exception 'FAIL anon verify key';
  exception when insufficient_privilege then null; end;
  begin perform public.start_admission_mock('du_science', 10); raise exception 'FAIL anon mock';
  exception when insufficient_privilege then null; end;
  execute 'reset role';
end $$;

-- 4. Learner A: weighted selection, resume, perfect score, idempotency -------
do $$
declare v jsonb; v2 jsonb; res jsonb; res2 jsonb; v_ans jsonb := '{}'; q jsonb; n int;
begin
  perform set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  v := public.start_admission_mock('du_science', 20);
  if jsonb_array_length(v->'questions') <> 20 then raise exception 'FAIL size %', jsonb_array_length(v->'questions'); end if;
  if (v->>'seconds_allowed')::int <> 900 then raise exception 'FAIL timing %', v->>'seconds_allowed'; end if;
  if (select count(*) from jsonb_array_elements(v->'questions') x where x->>'subject' not in ('physics','chemistry','math','biology')) > 0
    then raise exception 'FAIL subject outside exam'; end if;
  if (select min(c) from (select count(*) c from jsonb_array_elements(v->'questions') x group by x->>'subject') t) <> 5
     or (select count(distinct x->>'subject') from jsonb_array_elements(v->'questions') x) <> 4
    then raise exception 'FAIL weighting'; end if;
  if v::text like '%correct_index%' or v::text like '%explanation%' then raise exception 'FAIL key leaked before submit'; end if;
  if (select count(distinct x->>'id') from jsonb_array_elements(v->'questions') x) <> 20 then raise exception 'FAIL duplicate question'; end if;
  v2 := public.start_admission_mock('du_science', 20);
  if v2->>'attempt_id' <> v->>'attempt_id' then raise exception 'FAIL resume'; end if;
  insert into t_ctx values ('a_attempt', v->>'attempt_id');
  execute 'reset role';

  -- Build the perfect answer sheet as the owner (keys are not readable by learners).
  select jsonb_object_agg(k.question_id::text, k.correct_index) into v_ans
    from public.admission_question_keys k
   where k.question_id in (select (x->>'id')::uuid from jsonb_array_elements(v->'questions') x);

  execute 'set local role authenticated';
  res := public.submit_admission_mock((v->>'attempt_id')::uuid, v_ans);
  if (res->>'correct')::int <> 20 or (res->>'score')::numeric <> 20 or (res->>'xp_awarded')::int <> 50
     or (res->>'late')::boolean then raise exception 'FAIL perfect score %', res; end if;
  if jsonb_array_length(res->'review') <> 20 then raise exception 'FAIL review'; end if;
  res2 := public.submit_admission_mock((v->>'attempt_id')::uuid, '{}');
  if not (res2->>'already_submitted')::boolean or (res2->>'score')::numeric <> 20 then raise exception 'FAIL idempotent %', res2; end if;
  execute 'reset role';
  select count(*) into n from public.xp_events where user_id = 'aaaaaaaa-0000-4000-8000-000000000001' and source_type = 'admission_mock';
  if n <> 1 then raise exception 'FAIL xp event count %', n; end if;
end $$;

-- 5. Negative marking, small pool, late submission, daily XP cap, other user --
do $$
declare v jsonb; res jsonb; v_wrong jsonb; v_right jsonb; i int; v_id uuid;
begin
  perform set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  v := public.start_admission_mock('medical_mbbs', 100);
  -- pool for MBBS subjects = 35 seed questions
  if jsonb_array_length(v->'questions') <> 35 or (v->>'seconds_allowed')::int <> 1575 then raise exception 'FAIL mbbs size/timing %', v->>'seconds_allowed'; end if;
  execute 'reset role';
  select jsonb_object_agg(k.question_id::text, (k.correct_index + 1) % 4) into v_wrong
    from public.admission_question_keys k
   where k.question_id in (select (x->>'id')::uuid from jsonb_array_elements(v->'questions') x);
  execute 'set local role authenticated';
  res := public.submit_admission_mock((v->>'attempt_id')::uuid, v_wrong);
  if (res->>'wrong')::int <> 35 or (res->>'score')::numeric <> -8.75 or (res->>'xp_awarded')::int <> 0
    then raise exception 'FAIL negative marking %', res; end if;

  -- Late submission: graded, no XP.
  v := public.start_admission_mock('gst_a', 10);
  execute 'reset role';
  update public.admission_mock_attempts set deadline = now() - interval '5 minutes' where id = (v->>'attempt_id')::uuid;
  select jsonb_object_agg(k.question_id::text, k.correct_index) into v_right
    from public.admission_question_keys k
   where k.question_id in (select (x->>'id')::uuid from jsonb_array_elements(v->'questions') x);
  execute 'set local role authenticated';
  res := public.submit_admission_mock((v->>'attempt_id')::uuid, v_right);
  if not (res->>'late')::boolean or (res->>'xp_awarded')::int <> 0 or (res->>'correct')::int <> 10
    then raise exception 'FAIL late %', res; end if;

  -- Garbage answers count as skipped, never crash.
  v := public.start_admission_mock('gst_a', 10);
  res := public.submit_admission_mock((v->>'attempt_id')::uuid, '["not","an","object"]');
  if (res->>'skipped')::int <> 10 or (res->>'score')::numeric <> 0 then raise exception 'FAIL garbage %', res; end if;

  -- XP cap: 1 rewarded already; two more rewarded, the 4th is not.
  for i in 1..3 loop
    v := public.start_admission_mock('du_science', 10);
    execute 'reset role';
    select jsonb_object_agg(k.question_id::text, k.correct_index) into v_right
      from public.admission_question_keys k
     where k.question_id in (select (x->>'id')::uuid from jsonb_array_elements(v->'questions') x);
    execute 'set local role authenticated';
    res := public.submit_admission_mock((v->>'attempt_id')::uuid, v_right);
    if (i <= 2 and (res->>'xp_awarded')::int <> 50) or (i = 3 and (res->>'xp_awarded')::int <> 0)
      then raise exception 'FAIL xp cap round % %', i, res->>'xp_awarded'; end if;
  end loop;

  -- BUET has no MCQ section.
  begin perform public.start_admission_mock('buet', 10); raise exception 'FAIL buet mock';
  exception when invalid_parameter_value then null; end;

  if jsonb_array_length(public.my_admission_stats()->'exams') <> 3 then raise exception 'FAIL stats'; end if;
  execute 'reset role';

  -- User B cannot submit or read A's attempt.
  select t_ctx.v::uuid into v_id from t_ctx where t_ctx.k = 'a_attempt';
  perform set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin perform public.submit_admission_mock(v_id, '{}'); raise exception 'FAIL cross-user submit';
  exception when no_data_found then null; end;
  if exists (select 1 from public.admission_mock_attempts) then raise exception 'FAIL cross-user read'; end if;
  if jsonb_array_length(public.my_admission_stats()->'exams') <> 0 then raise exception 'FAIL B stats'; end if;
  execute 'reset role';
end $$;

-- 6. Teacher review queue ------------------------------------------------------
do $$
declare v_draft uuid; v_draft2 uuid; res jsonb; v_q uuid;
begin
  insert into public.content_drafts (subject, payload, generator_model)
  values ('physics', '{"prompt_bn":"1 kg ভরের বস্তুর ওজন কত? (g = 9.8 m/s²)","options":["9.8 N","1 N","98 N","0.98 N"],"correct_index":0,"explanation_bn":"W = mg = 1 × 9.8 = 9.8 N।"}', 'test')
  returning id into v_draft;
  insert into public.content_drafts (subject, payload, generator_model)
  values ('physics', '{"prompt_bn":"broken","options":["a","a","b","c"],"correct_index":7,"explanation_bn":"x"}', 'test')
  returning id into v_draft2;

  -- Learner B is not a reviewer.
  perform set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000002","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin perform public.list_content_drafts(); raise exception 'FAIL learner listed drafts';
  exception when insufficient_privilege then null; end;
  begin perform public.review_content_draft(v_draft, true); raise exception 'FAIL learner approved';
  exception when insufficient_privilege then null; end;
  begin update public.profiles set role = 'teacher' where user_id = 'aaaaaaaa-0000-4000-8000-000000000002';
        raise exception 'FAIL learner self-promoted';
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  update public.profiles set role = 'teacher' where user_id = 'aaaaaaaa-0000-4000-8000-000000000003';
  perform set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000003","role":"authenticated"}', true);
  execute 'set local role authenticated';
  if jsonb_array_length(public.list_content_drafts()) <> 2 then raise exception 'FAIL list drafts'; end if;
  begin perform public.review_content_draft(v_draft2, true); raise exception 'FAIL invalid draft approved';
  exception when invalid_parameter_value then null; end;
  res := public.review_content_draft(v_draft2, false, 'duplicate options');
  if res->>'status' <> 'rejected' then raise exception 'FAIL reject'; end if;
  res := public.review_content_draft(v_draft, true, 'checked');
  v_q := (res->>'question_id')::uuid;
  begin perform public.review_content_draft(v_draft, true); raise exception 'FAIL double review';
  exception when raise_exception then null; end;
  execute 'reset role';
  if not exists (select 1 from public.admission_questions q join public.admission_question_keys k on k.question_id = q.id
                  where q.id = v_q and q.origin = 'ai_draft_reviewed' and k.correct_index = 0
                    and q.reviewed_by = 'aaaaaaaa-0000-4000-8000-000000000003')
    then raise exception 'FAIL approved question not published'; end if;
end $$;

-- 7. Research refunds: budget returned on our failures, not on safety blocks --
do $$
declare v_uid uuid := 'aaaaaaaa-0000-4000-8000-000000000002'; r1 uuid; r2 uuid; r3 uuid; v_count int; v_bal int;
begin
  insert into public.token_ledger (user_id, delta, reason, ref_id) values (v_uid, 100, 'earn', gen_random_uuid());
  insert into public.ai_usage_buckets (user_id, usage_date, bucket, request_count) values (v_uid, private.dhaka_today(), 'research', 3)
  on conflict (user_id, usage_date, bucket) do update set request_count = 3;
  insert into public.research_requests (user_id, query, cost) values (v_uid, 'provider failure case', 10) returning id into r1;
  insert into public.research_requests (user_id, query, cost) values (v_uid, 'blocked by safety filter', 10) returning id into r2;
  insert into public.research_requests (user_id, query, cost, created_at) values (v_uid, 'crashed function case', 10, now() - interval '20 minutes') returning id into r3;
  insert into public.token_ledger (user_id, delta, reason, ref_id) values (v_uid, -10, 'spend_research', r1), (v_uid, -10, 'spend_research', r2), (v_uid, -10, 'spend_research', r3);

  execute 'set local role service_role';
  perform public.finish_research(p_request_id => r1, p_ok => false, p_answer => null, p_sources => '[]', p_refund_budget => true);
  perform public.finish_research(p_request_id => r2, p_ok => false, p_answer => null, p_sources => '[]');   -- old 4-arg call shape
  perform public.finish_research(p_request_id => r1, p_ok => false, p_answer => null, p_sources => '[]', p_refund_budget => true);  -- replay
  execute 'reset role';
  select request_count into v_count from public.ai_usage_buckets where user_id = v_uid and bucket = 'research' and usage_date = private.dhaka_today();
  if v_count <> 2 then raise exception 'FAIL budget refund (expected 2, got %)', v_count; end if;

  perform private.refund_stale_research();
  select request_count into v_count from public.ai_usage_buckets where user_id = v_uid and bucket = 'research' and usage_date = private.dhaka_today();
  if v_count <> 1 then raise exception 'FAIL stale refund budget (got %)', v_count; end if;
  if (select count(*) from public.token_ledger where user_id = v_uid and reason = 'refund_research') <> 3 then raise exception 'FAIL token refunds'; end if;
  if (select count(*) from public.research_requests where user_id = v_uid and status = 'failed') <> 3 then raise exception 'FAIL statuses'; end if;
end $$;

-- 8. Autopilot secret, schedules, health, mastery -------------------------------
do $$
declare v_secret text; v jsonb; v_lesson uuid; v_ch uuid;
begin
  select secret into v_secret from private.autopilot_config where id = 1;
  if char_length(v_secret) <> 64 then raise exception 'FAIL secret length'; end if;
  execute 'set local role service_role';
  if not public.autopilot_verify_key(v_secret) then raise exception 'FAIL verify good key'; end if;
  if public.autopilot_verify_key('wrong') or public.autopilot_verify_key(null) then raise exception 'FAIL verify bad key'; end if;
  execute 'reset role';
  if (select count(*) from cron.job where jobname like 'dibasala-%') <> 5 then raise exception 'FAIL cron jobs'; end if;
  v := public.system_health();
  if v->>'status' is null or (v->>'question_bank')::int < 42 then raise exception 'FAIL health %', v; end if;
  -- Health grading per task schedule (rolled back with the test transaction).
  delete from public.autopilot_runs;
  insert into public.autopilot_runs (task, started_at, finished_at, status) values
    ('models',  now() - interval '2 hours',  now() - interval '2 hours',  'ok'),
    ('links',   now() - interval '2 hours',  now() - interval '2 hours',  'partial'),
    ('content', now() - interval '90 hours', now() - interval '90 hours', 'ok');
  v := public.system_health();
  if v->>'status' <> 'ok' or v#>>'{tasks,content,health}' <> 'ok' then raise exception 'FAIL health content 90h should be ok %', v; end if;
  update public.autopilot_runs set started_at = now() - interval '60 hours', finished_at = now() - interval '60 hours' where task = 'models';
  v := public.system_health();
  if v->>'status' <> 'degraded' or v#>>'{tasks,models,health}' <> 'degraded' then raise exception 'FAIL health models 60h should be degraded %', v; end if;
  update public.autopilot_runs set started_at = now() - interval '2 hours', finished_at = now() - interval '2 hours' where task = 'models';
  insert into public.autopilot_runs (task, started_at, status) values ('links', now() - interval '90 minutes', 'running');
  v := public.system_health();
  if v#>>'{tasks,links,health}' <> 'degraded' then raise exception 'FAIL health stuck running %', v; end if;
  execute 'set local role anon';
  v := public.system_health();
  execute 'reset role';
  if v->>'status' is null then raise exception 'FAIL health as anon'; end if;

  select l.id, l.chapter_id into v_lesson, v_ch from public.lessons l
    join public.curriculum_chapters c on c.id = l.chapter_id
   where l.status = 'published' and c.syllabus_year = 2026 order by l.sort_order limit 1;
  perform set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000003","role":"authenticated"}', true);
  execute 'set local role authenticated';
  v := public.my_chapter_mastery(2026::smallint);
  if v_lesson is not null and (select (x->>'level')::int from jsonb_array_elements(v) x where x->>'chapter_id' = v_ch::text) <> 0
    then raise exception 'FAIL mastery level 0 %', v; end if;
  execute 'reset role';
  if v_lesson is not null then
    insert into public.lesson_progress (user_id, lesson_id, completed_at, seconds_spent)
    values ('aaaaaaaa-0000-4000-8000-000000000003', v_lesson, now(), 120);
    execute 'set local role authenticated';
    v := public.my_chapter_mastery(2026::smallint);
    if (select (x->>'level')::int from jsonb_array_elements(v) x where x->>'chapter_id' = v_ch::text) not in (1, 2)
      then raise exception 'FAIL mastery after lesson %', v; end if;
    execute 'reset role';
  end if;
  perform set_config('request.jwt.claims', '', true);
end $$;

select 'ALL CURRICULUM/ADMISSION/AUTOPILOT TESTS PASSED' as result;
