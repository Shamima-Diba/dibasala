-- Validation suite for 20261130090000_store_ready_account_rights_cq.sql
-- Run inside BEGIN ... ROLLBACK after the migration. Any failed assertion raises.

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
       extensions.crypt('x-test-only', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now()
  from (values ('bbbbbbbb-0000-4000-8000-000000000001'::uuid, 'del-a@test.invalid'),
               ('bbbbbbbb-0000-4000-8000-000000000002'::uuid, 'del-b@test.invalid')) u(id, email);

-- Give user A data in many tables so cascades are exercised.
do $$
declare v_course uuid; v_conv uuid; v_lesson uuid;
begin
  select id into v_course from public.courses where status = 'published' limit 1;
  select id into v_lesson from public.lessons where status = 'published' limit 1;
  insert into public.enrollments (user_id, course_id) values ('bbbbbbbb-0000-4000-8000-000000000001', v_course);
  insert into public.bookmarks (user_id, course_id) values ('bbbbbbbb-0000-4000-8000-000000000001', v_course);
  insert into public.learner_checklist (user_id, task_key, completed) values ('bbbbbbbb-0000-4000-8000-000000000001', 'a', true);
  insert into public.lesson_progress (user_id, lesson_id, completed_at, seconds_spent) values ('bbbbbbbb-0000-4000-8000-000000000001', v_lesson, now(), 60);
  insert into public.ai_conversations (user_id, title) values ('bbbbbbbb-0000-4000-8000-000000000001', 'qa') returning id into v_conv;
  insert into public.ai_messages (conversation_id, role, content) values (v_conv, 'user', 'hello');
  insert into public.ai_conversations (user_id, title) values ('bbbbbbbb-0000-4000-8000-000000000002', 'keep');
end $$;

-- 1. Creative questions -------------------------------------------------------
do $$
declare v int;
begin
  select count(*) into v from public.creative_questions where status = 'published';
  if v < 8 then raise exception 'FAIL cq seed count %', v; end if;
  if exists (select 1 from public.creative_questions where not private.cq_parts_valid(parts)) then raise exception 'FAIL cq invalid parts'; end if;
  -- validator rejects bad shapes
  if private.cq_parts_valid('[{"label":"ক","marks":1,"prompt_bn":"aaaaa","points_bn":["xx"]}]') then raise exception 'FAIL cq 1 part accepted'; end if;
  if private.cq_parts_valid('[{"label":"ক","marks":2,"prompt_bn":"aaaaa","points_bn":["xx"]},{"label":"খ","marks":2,"prompt_bn":"aaaaa","points_bn":["xx"]},{"label":"গ","marks":3,"prompt_bn":"aaaaa","points_bn":["xx"]},{"label":"ঘ","marks":3,"prompt_bn":"aaaaa","points_bn":["xx"]}]')
    then raise exception 'FAIL cq wrong mark pattern accepted'; end if;
  if private.cq_parts_valid('[{"label":"খ","marks":2,"prompt_bn":"aaaaa","points_bn":["xx"]},{"label":"ক","marks":4,"prompt_bn":"aaaaa","points_bn":["xx"]},{"label":"গ","marks":4,"prompt_bn":"aaaaa","points_bn":["xx"]}]')
    then raise exception 'FAIL cq label order accepted'; end if;
  if not private.cq_parts_valid('[{"label":"ক","marks":2,"prompt_bn":"aaaaa","points_bn":["xx"]},{"label":"খ","marks":4,"prompt_bn":"aaaaa","points_bn":["xx"]},{"label":"গ","marks":4,"prompt_bn":"aaaaa","points_bn":["xx"]}]')
    then raise exception 'FAIL cq math pattern rejected'; end if;
  -- anon can read published, cannot write
  execute 'set local role anon';
  select count(*) into v from public.creative_questions;
  if v < 8 then raise exception 'FAIL anon cq read %', v; end if;
  begin
    insert into public.creative_questions (slug, subject_code, chapter_no, stem_bn, parts) values ('x-hack', 'ssc_math', 3, repeat('ক', 30), '[]');
    raise exception 'FAIL anon cq insert allowed';
  exception when insufficient_privilege then null; end;
  execute 'reset role';
  update public.creative_questions set status = 'draft' where slug = 'math-12-linear-pair';
  execute 'set local role anon';
  if exists (select 1 from public.creative_questions where slug = 'math-12-linear-pair') then raise exception 'FAIL draft cq visible'; end if;
  execute 'reset role';
  update public.creative_questions set status = 'published' where slug = 'math-12-linear-pair';
end $$;

-- 2. export_my_data -------------------------------------------------------------
do $$
declare v jsonb;
begin
  execute 'set local role anon';
  begin perform public.export_my_data(); raise exception 'FAIL anon export allowed';
  exception when insufficient_privilege then null; end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  v := public.export_my_data();
  execute 'reset role';
  if v->>'format' <> 'dibasala-export-v1' then raise exception 'FAIL export format'; end if;
  if v->'account'->>'email' <> 'del-a@test.invalid' then raise exception 'FAIL export account'; end if;
  if jsonb_array_length(v->'bookmarks') <> 1 or jsonb_array_length(v->'enrollments') <> 1 then raise exception 'FAIL export rows'; end if;
  if jsonb_array_length(v->'ai_conversations') <> 1 or v->'ai_conversations'->0->'messages'->0->>'content' <> 'hello' then raise exception 'FAIL export ai'; end if;
  if v::text like '%del-b@test.invalid%' or v::text like '%"keep"%' then raise exception 'FAIL export leaked another user'; end if;
end $$;

-- 3. delete_my_ai_history ------------------------------------------------------
do $$
declare v jsonb;
begin
  perform set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  v := public.delete_my_ai_history();
  execute 'reset role';
  if (v->>'deleted_conversations')::int <> 1 then raise exception 'FAIL ai history count %', v; end if;
  if exists (select 1 from public.ai_conversations where user_id = 'bbbbbbbb-0000-4000-8000-000000000001') then raise exception 'FAIL ai history remains'; end if;
  if not exists (select 1 from public.ai_conversations where user_id = 'bbbbbbbb-0000-4000-8000-000000000002') then raise exception 'FAIL other user ai deleted'; end if;
end $$;

-- 4. delete_my_account guards --------------------------------------------------
do $$
declare v jsonb; v_now bigint := extract(epoch from now())::bigint;
begin
  -- anon
  execute 'set local role anon';
  begin perform public.delete_my_account('DELETE'); raise exception 'FAIL anon delete allowed';
  exception when insufficient_privilege then null; end;
  execute 'reset role';
  -- wrong confirmation word
  perform set_config('request.jwt.claims', format('{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"password","timestamp":%s}]}', v_now), true);
  execute 'set local role authenticated';
  begin perform public.delete_my_account('delete'); raise exception 'FAIL wrong confirm accepted';
  exception when invalid_parameter_value then null; end;
  execute 'reset role';
  -- stale authentication (1 hour ago) is refused
  perform set_config('request.jwt.claims', format('{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"password","timestamp":%s}]}', v_now - 3600), true);
  execute 'set local role authenticated';
  begin perform public.delete_my_account('DELETE'); raise exception 'FAIL stale auth accepted';
  exception when insufficient_privilege then null; end;
  execute 'reset role';
  -- no amr claim at all is refused
  perform set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin perform public.delete_my_account('DELETE'); raise exception 'FAIL missing amr accepted';
  exception when insufficient_privilege then null; end;
  execute 'reset role';
  if not exists (select 1 from auth.users where id = 'bbbbbbbb-0000-4000-8000-000000000001') then raise exception 'FAIL user deleted by refused call'; end if;

  -- fresh authentication → real deletion, everything cascades, user B untouched
  perform set_config('request.jwt.claims', format('{"sub":"bbbbbbbb-0000-4000-8000-000000000001","role":"authenticated","amr":[{"method":"password","timestamp":%s}]}', v_now - 60), true);
  execute 'set local role authenticated';
  v := public.delete_my_account('DELETE');
  execute 'reset role';
  if (v->>'deleted')::boolean is not true then raise exception 'FAIL delete result %', v; end if;
  if exists (select 1 from auth.users where id = 'bbbbbbbb-0000-4000-8000-000000000001') then raise exception 'FAIL auth user remains'; end if;
  if exists (select 1 from public.profiles where user_id = 'bbbbbbbb-0000-4000-8000-000000000001')
     or exists (select 1 from public.enrollments where user_id = 'bbbbbbbb-0000-4000-8000-000000000001')
     or exists (select 1 from public.bookmarks where user_id = 'bbbbbbbb-0000-4000-8000-000000000001')
     or exists (select 1 from public.lesson_progress where user_id = 'bbbbbbbb-0000-4000-8000-000000000001')
     or exists (select 1 from public.learner_checklist where user_id = 'bbbbbbbb-0000-4000-8000-000000000001')
    then raise exception 'FAIL personal rows survived deletion'; end if;
  if not exists (select 1 from auth.users where id = 'bbbbbbbb-0000-4000-8000-000000000002') then raise exception 'FAIL other user deleted'; end if;
  perform set_config('request.jwt.claims', '', true);
end $$;

select 'ALL STORE-READY / ACCOUNT-RIGHTS / CQ TESTS PASSED' as result;
