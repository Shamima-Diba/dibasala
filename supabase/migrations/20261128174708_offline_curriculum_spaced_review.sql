-- =============================================================================
-- DIBASALA Phase 1: offline-first learning core
--
--   1. NCTB curriculum taxonomy (subjects + chapters, SSC 2026 short syllabus)
--   2. Spaced-repetition "mistake notebook" (Leitner boxes, server-scheduled)
--   3. Idempotent quiz submission so answers taken OFFLINE can be replayed
--      safely from the device outbox (no double XP, no duplicate attempts)
--   4. Server-side lesson completion (progress % computed by the database,
--      never trusted from the client)
--   5. Single-request course bundles for offline download + version check
--   6. Advisor fixes: per-row auth.uid() re-evaluation in two RLS policies
--
-- Additive and re-runnable: every object uses IF NOT EXISTS / OR REPLACE and
-- existing learner data is preserved. Answer keys never leave the database
-- except inside the post-submission review of a graded attempt.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Curriculum taxonomy
-- -----------------------------------------------------------------------------
create table if not exists public.curriculum_subjects (
  code        text primary key check (code ~ '^[a-z0-9_]{2,40}$'),
  name_bn     text not null check (char_length(name_bn) between 1 and 120),
  name_en     text not null check (char_length(name_en) between 1 and 120),
  stage       text not null check (stage in ('primary', 'junior', 'ssc', 'hsc')),
  grade_from  smallint not null check (grade_from between 1 and 12),
  grade_to    smallint not null check (grade_to between 1 and 12),
  stream      text not null default 'common' check (stream in ('common', 'science', 'humanities', 'business')),
  sort_order  integer not null default 0,
  constraint curriculum_subjects_grade_range check (grade_from <= grade_to)
);

create table if not exists public.curriculum_chapters (
  id                 uuid primary key default gen_random_uuid(),
  subject_code       text not null references public.curriculum_subjects(code) on delete cascade,
  chapter_no         smallint not null check (chapter_no between 1 and 60),
  title_bn           text not null check (char_length(title_bn) between 1 and 200),
  title_en           text,
  in_short_syllabus  boolean not null default false,
  syllabus_year      smallint not null check (syllabus_year between 2020 and 2100),
  unique (subject_code, chapter_no, syllabus_year)
);
create index if not exists curriculum_chapters_subject_idx
  on public.curriculum_chapters (subject_code, syllabus_year, chapter_no);

alter table public.curriculum_subjects enable row level security;
alter table public.curriculum_chapters enable row level security;
drop policy if exists "curriculum subjects are public" on public.curriculum_subjects;
create policy "curriculum subjects are public" on public.curriculum_subjects
  for select to anon, authenticated using (true);
drop policy if exists "curriculum chapters are public" on public.curriculum_chapters;
create policy "curriculum chapters are public" on public.curriculum_chapters
  for select to anon, authenticated using (true);
revoke insert, update, delete on public.curriculum_subjects, public.curriculum_chapters from anon, authenticated;
grant select on public.curriculum_subjects, public.curriculum_chapters to anon, authenticated;

-- Link existing content to the taxonomy (nullable: legacy rows stay valid).
alter table public.courses add column if not exists subject_code text
  references public.curriculum_subjects(code) on delete set null;
alter table public.lessons add column if not exists chapter_id uuid
  references public.curriculum_chapters(id) on delete set null;
alter table public.lessons add column if not exists estimated_minutes smallint
  check (estimated_minutes is null or estimated_minutes between 1 and 240);
create index if not exists courses_subject_code_idx on public.courses (subject_code);
create index if not exists lessons_chapter_id_idx on public.lessons (chapter_id);

-- Seed: SSC (Class 9-10) subjects. Chapter lists marked in_short_syllabus come
-- from the SSC 2026 reorganised (short) syllabus published by NCTB/MoE.
insert into public.curriculum_subjects (code, name_bn, name_en, stage, grade_from, grade_to, stream, sort_order) values
  ('ssc_physics',      'পদার্থবিজ্ঞান',          'Physics',                     'ssc', 9, 10, 'science', 10),
  ('ssc_chemistry',    'রসায়ন',                 'Chemistry',                   'ssc', 9, 10, 'science', 20),
  ('ssc_biology',      'জীববিজ্ঞান',             'Biology',                     'ssc', 9, 10, 'science', 30),
  ('ssc_higher_math',  'উচ্চতর গণিত',           'Higher Mathematics',          'ssc', 9, 10, 'science', 40),
  ('ssc_math',         'গণিত',                   'Mathematics',                 'ssc', 9, 10, 'common',  50),
  ('ssc_ict',          'তথ্য ও যোগাযোগ প্রযুক্তি', 'ICT',                         'ssc', 9, 10, 'common',  60),
  ('ssc_bgs',          'বাংলাদেশ ও বিশ্বপরিচয়',   'Bangladesh & Global Studies', 'ssc', 9, 10, 'common',  70),
  ('ssc_english_2',    'ইংরেজি দ্বিতীয় পত্র',      'English 2nd Paper',           'ssc', 9, 10, 'common',  80)
on conflict (code) do update set
  name_bn = excluded.name_bn, name_en = excluded.name_en, stage = excluded.stage,
  grade_from = excluded.grade_from, grade_to = excluded.grade_to,
  stream = excluded.stream, sort_order = excluded.sort_order;

insert into public.curriculum_chapters (subject_code, chapter_no, title_bn, title_en, in_short_syllabus, syllabus_year)
select v.subject_code, v.chapter_no, v.title_bn, v.title_en, v.short, 2026
from (values
  -- Physics: full NCTB Class 9-10 table of contents; short syllabus = 1,2,3,4,7,8,10
  ('ssc_physics', 1,  'ভৌত রাশি এবং পরিমাপ',                 'Physical Quantities and Measurement', true),
  ('ssc_physics', 2,  'গতি',                                 'Motion', true),
  ('ssc_physics', 3,  'বল',                                  'Force', true),
  ('ssc_physics', 4,  'কাজ, ক্ষমতা ও শক্তি',                  'Work, Power and Energy', true),
  ('ssc_physics', 5,  'পদার্থের অবস্থা ও চাপ',                 'State of Matter and Pressure', false),
  ('ssc_physics', 6,  'বস্তুর উপর তাপের প্রভাব',              'Effect of Heat on Matter', false),
  ('ssc_physics', 7,  'তরঙ্গ ও শব্দ',                         'Waves and Sound', true),
  ('ssc_physics', 8,  'আলোর প্রতিফলন',                       'Reflection of Light', true),
  ('ssc_physics', 9,  'আলোর প্রতিসরণ',                       'Refraction of Light', false),
  ('ssc_physics', 10, 'স্থির বিদ্যুৎ',                         'Static Electricity', true),
  ('ssc_physics', 11, 'চল বিদ্যুৎ',                           'Current Electricity', false),
  ('ssc_physics', 12, 'বিদ্যুতের চৌম্বক ক্রিয়া',               'Magnetic Effects of Current', false),
  ('ssc_physics', 13, 'আধুনিক পদার্থবিজ্ঞান ও ইলেকট্রনিক্স',     'Modern Physics and Electronics', false),
  ('ssc_physics', 14, 'জীবন বাঁচাতে পদার্থবিজ্ঞান',             'Physics to Save Lives', false),
  -- Chemistry (short syllabus chapters)
  ('ssc_chemistry', 3,  'পদার্থের গঠন',                       'Structure of Matter', true),
  ('ssc_chemistry', 4,  'পর্যায় সারণি',                        'Periodic Table', true),
  ('ssc_chemistry', 5,  'রাসায়নিক বন্ধন',                     'Chemical Bonds', true),
  ('ssc_chemistry', 6,  'মোলের ধারণা ও রাসায়নিক গণনা',         'Mole Concept and Chemical Counting', true),
  ('ssc_chemistry', 7,  'রাসায়নিক বিক্রিয়া',                   'Chemical Reactions', true),
  ('ssc_chemistry', 11, 'খনিজ সম্পদ: জীবাশ্ম',                 'Mineral Resources: Fossils', true),
  -- Biology
  ('ssc_biology', 1,  'জীবন পাঠ',                            'Lessons on Life', true),
  ('ssc_biology', 2,  'জীবকোষ ও টিস্যু',                      'Cell and Tissue', true),
  ('ssc_biology', 3,  'কোষ বিভাজন',                          'Cell Division', true),
  ('ssc_biology', 4,  'জীবনীশক্তি',                          'Bioenergetics', true),
  ('ssc_biology', 11, 'জীবের প্রজনন',                         'Reproduction', true),
  ('ssc_biology', 12, 'জীবের বংশগতি ও বিবর্তন',               'Heredity and Evolution', true),
  ('ssc_biology', 13, 'জীবের পরিবেশ',                         'Environment', true),
  -- Higher Mathematics
  ('ssc_higher_math', 2,  'বীজগাণিতিক রাশি',                  'Algebraic Expressions', true),
  ('ssc_higher_math', 7,  'অসীম ধারা',                        'Infinite Series', true),
  ('ssc_higher_math', 8,  'ত্রিকোণমিতি',                       'Trigonometry', true),
  ('ssc_higher_math', 9,  'সূচকীয় ও লগারিদমীয় ফাংশন',         'Exponential and Logarithmic Functions', true),
  ('ssc_higher_math', 10, 'দ্বিপদী বিস্তৃতি',                   'Binomial Expansion', true),
  ('ssc_higher_math', 12, 'সমতলীয় ভেক্টর',                    'Plane Vectors', true),
  -- Mathematics
  ('ssc_math', 2,  'সেট ও ফাংশন',                            'Sets and Functions', true),
  ('ssc_math', 3,  'বীজগাণিতিক রাশি',                         'Algebraic Expressions', true),
  ('ssc_math', 7,  'ব্যবহারিক জ্যামিতি',                       'Practical Geometry', true),
  ('ssc_math', 8,  'বৃত্ত',                                   'Circle', true),
  ('ssc_math', 9,  'ত্রিকোণমিতিক অনুপাত',                     'Trigonometric Ratios', true),
  ('ssc_math', 11, 'বীজগাণিতিক অনুপাত ও সমানুপাত',              'Algebraic Ratio and Proportion', true),
  ('ssc_math', 16, 'পরিমিতি',                                'Mensuration', true),
  ('ssc_math', 17, 'পরিসংখ্যান',                              'Statistics', true),
  -- ICT
  ('ssc_ict', 2, 'কম্পিউটার রক্ষণাবেক্ষণ ও সাইবার নিরাপত্তা',   'Computer Maintenance and Cyber Security', true),
  ('ssc_ict', 4, 'আমার লেখালেখি ও হিসাব',                     'Word Processing and Spreadsheets', true),
  ('ssc_ict', 5, 'মাল্টিমিডিয়া ও গ্রাফিক্স',                   'Multimedia and Graphics', true),
  ('ssc_ict', 6, 'প্রোগ্রামিংয়ের মাধ্যমে সমস্যার সমাধান',       'Problem Solving through Programming', true),
  -- Bangladesh & Global Studies
  ('ssc_bgs', 2,  'বাংলাদেশের স্বাধীনতা',                      'Independence of Bangladesh', true),
  ('ssc_bgs', 3,  'সৌরজগৎ ও ভূমণ্ডল',                         'Solar System and the Earth', true),
  ('ssc_bgs', 6,  'রাষ্ট্র, নাগরিকতা ও আইন',                   'State, Citizenship and Law', true),
  ('ssc_bgs', 10, 'জাতীয় সম্পদ ও অর্থনৈতিক ব্যবস্থা',           'National Resources and Economic System', true),
  ('ssc_bgs', 11, 'অর্থনৈতিক নির্দেশকসমূহ ও বাংলাদেশের অর্থনীতি', 'Economic Indicators and the Economy of Bangladesh', true),
  ('ssc_bgs', 13, 'বাংলাদেশের পরিবার কাঠামো ও সামাজিকীকরণ',      'Family Structure and Socialisation', true)
) as v(subject_code, chapter_no, title_bn, title_en, short)
on conflict (subject_code, chapter_no, syllabus_year) do update set
  title_bn = excluded.title_bn, title_en = excluded.title_en,
  in_short_syllabus = excluded.in_short_syllabus;

-- Map existing published content onto the taxonomy.
update public.courses set subject_code = 'ssc_physics' where slug = 'force-and-motion' and subject_code is distinct from 'ssc_physics';
update public.courses set subject_code = 'ssc_math'    where slug = 'algebra-foundations' and subject_code is distinct from 'ssc_math';
update public.courses set subject_code = 'ssc_bgs'     where slug = 'bangladesh-world-identity' and subject_code is distinct from 'ssc_bgs';
update public.courses set subject_code = 'ssc_english_2' where slug = 'english-grammar-essentials' and subject_code is distinct from 'ssc_english_2';

update public.lessons l set chapter_id = ch.id, estimated_minutes = coalesce(l.estimated_minutes, 15)
from public.courses c, public.curriculum_chapters ch
where l.course_id = c.id and c.slug = 'force-and-motion'
  and ch.subject_code = 'ssc_physics' and ch.syllabus_year = 2026
  and ch.chapter_no = case l.slug
        when 'ssc-physics-chapter-1-physical-quantities' then 1
        when 'ssc-physics-chapter-2-motion' then 2
        when 'ssc-physics-chapter-3-force' then 3 end
  and l.chapter_id is distinct from ch.id;
update public.lessons l set chapter_id = ch.id
from public.courses c, public.curriculum_chapters ch
where l.course_id = c.id and c.slug = 'algebra-foundations' and l.slug = 'variables-and-expressions'
  and ch.subject_code = 'ssc_math' and ch.chapter_no = 3 and ch.syllabus_year = 2026
  and l.chapter_id is distinct from ch.id;
update public.lessons set estimated_minutes = 10 where estimated_minutes is null;

-- -----------------------------------------------------------------------------
-- 2. Spaced repetition (Leitner) review cards
-- -----------------------------------------------------------------------------
create table if not exists public.review_cards (
  user_id      uuid not null references auth.users(id) on delete cascade,
  question_id  uuid not null references public.quiz_questions(id) on delete cascade,
  box          smallint not null default 1 check (box between 1 and 6),
  due_at       timestamptz not null default now(),
  reps         integer not null default 0 check (reps >= 0),
  lapses       integer not null default 0 check (lapses >= 0),
  last_correct boolean,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index if not exists review_cards_user_due_idx on public.review_cards (user_id, due_at);
create index if not exists review_cards_question_idx on public.review_cards (question_id);

alter table public.review_cards enable row level security;
drop policy if exists "learners read own review cards" on public.review_cards;
create policy "learners read own review cards" on public.review_cards
  for select to authenticated using (user_id = (select auth.uid()));
-- Writes only through SECURITY DEFINER scheduling functions below.
revoke all on public.review_cards from anon, authenticated;
grant select on public.review_cards to authenticated;

-- Leitner interval for the box a card is moving INTO.
create or replace function private.review_interval(p_box smallint)
returns interval language sql immutable set search_path = '' as $$
  select case p_box
    when 1 then interval '0'
    when 2 then interval '1 day'
    when 3 then interval '3 days'
    when 4 then interval '7 days'
    when 5 then interval '16 days'
    else        interval '35 days'
  end;
$$;

-- Schedule one answer. Wrong answers create/reset a card; correct answers only
-- promote existing cards (questions answered right first time need no review).
-- Returns the new box, or null if no card exists / was created.
create or replace function private.schedule_review(p_user uuid, p_question uuid, p_correct boolean)
returns smallint language plpgsql security definer set search_path = '' as $$
declare
  v_box smallint;
begin
  if p_correct then
    update public.review_cards rc
       set box = least(rc.box + 1, 6)::smallint,
           due_at = now() + private.review_interval(least(rc.box + 1, 6)::smallint),
           reps = rc.reps + 1, last_correct = true, updated_at = now()
     where rc.user_id = p_user and rc.question_id = p_question
     returning rc.box into v_box;
  else
    insert into public.review_cards as rc (user_id, question_id, box, due_at, reps, lapses, last_correct)
    values (p_user, p_question, 1, now(), 1, 1, false)
    on conflict (user_id, question_id) do update
       set box = 1, due_at = now(), reps = rc.reps + 1, lapses = rc.lapses + 1,
           last_correct = false, updated_at = now()
    returning rc.box into v_box;
  end if;
  return v_box;
end;
$$;
revoke all on function private.review_interval(smallint) from public, anon, authenticated;
revoke all on function private.schedule_review(uuid, uuid, boolean) from public, anon, authenticated;

-- Allow XP for mastering a reviewed question (reaching box 6), once per question.
alter table public.xp_events drop constraint if exists xp_events_source_type_check;
alter table public.xp_events add constraint xp_events_source_type_check
  check (source_type = any (array['lesson_completed', 'quiz_passed', 'review_mastered']));

-- -----------------------------------------------------------------------------
-- 3. Idempotent quiz submission (online + offline replay)
-- -----------------------------------------------------------------------------
alter table public.quiz_attempts add column if not exists client_attempt_id uuid;
alter table public.quiz_attempts add column if not exists source text not null default 'online';
alter table public.quiz_attempts drop constraint if exists quiz_attempts_source_check;
alter table public.quiz_attempts add constraint quiz_attempts_source_check
  check (source in ('online', 'offline_sync'));
create unique index if not exists quiz_attempts_user_client_attempt_uidx
  on public.quiz_attempts (user_id, client_attempt_id) where client_attempt_id is not null;

-- Builds the per-question review JSON for a stored answer map.
create or replace function private.quiz_review(p_quiz_id uuid, p_answers jsonb)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'question_id', qq.id,
           'correct_option_id', k.correct_option_id,
           'explanation_bn', k.explanation_bn,
           'selected_option_id', p_answers ->> qq.id::text,
           'is_correct', coalesce((p_answers ->> qq.id::text) = k.correct_option_id, false)
         ) order by qq.sort_order, qq.id), '[]'::jsonb)
  from public.quiz_questions qq
  join public.quiz_question_keys k on k.question_id = qq.id
  where qq.quiz_id = p_quiz_id;
$$;
revoke all on function private.quiz_review(uuid, jsonb) from public, anon, authenticated;

create or replace function public.submit_quiz_attempt_v2(
  p_quiz_id uuid,
  p_answers jsonb,
  p_client_attempt_id uuid default null,
  p_source text default 'online'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid      uuid := (select auth.uid());
  v_pass     smallint;
  v_total    integer;
  v_missing  integer;
  v_correct  integer;
  v_score    smallint;
  v_passed   boolean;
  v_attempt  uuid;
  v_xp       integer := 0;
  v_recent   integer;
  v_existing public.quiz_attempts%rowtype;
  v_unknown  integer;
  v_row      record;
begin
  if v_uid is null then
    raise exception 'Sign in required' using errcode = '28000';
  end if;
  if p_source not in ('online', 'offline_sync') then
    raise exception 'Invalid source' using errcode = '22023';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 20000 then
    raise exception 'answers must be a JSON object of question_id -> option_id' using errcode = '22023';
  end if;

  -- Replay protection: the device outbox may resend after a lost response.
  if p_client_attempt_id is not null then
    select * into v_existing from public.quiz_attempts
     where user_id = v_uid and client_attempt_id = p_client_attempt_id;
    if found then
      return jsonb_build_object(
        'attempt_id', v_existing.id, 'correct_count', v_existing.correct_count,
        'total_count', v_existing.total_count, 'score_percent', v_existing.score_percent,
        'passed', v_existing.passed, 'xp_awarded', 0, 'replayed', true,
        'review', private.quiz_review(v_existing.quiz_id, v_existing.answers));
    end if;
  end if;

  select q.pass_percent into v_pass from public.quizzes q
   where q.id = p_quiz_id and q.status = 'published'
     and exists (select 1 from public.courses c where c.id = q.course_id and c.status = 'published');
  if not found then
    raise exception 'Quiz not available' using errcode = 'P0002';
  end if;

  -- Reject keys that are not questions of this quiz and over-long option ids.
  select count(*) into v_unknown
    from jsonb_each(p_answers) a
   where not exists (select 1 from public.quiz_questions qq where qq.quiz_id = p_quiz_id and qq.id::text = a.key)
      or jsonb_typeof(a.value) <> 'string' or char_length(a.value #>> '{}') > 16;
  if v_unknown > 0 then
    raise exception 'answers contain unknown questions or invalid option ids' using errcode = '22023';
  end if;

  select count(*) into v_recent from public.quiz_attempts
   where user_id = v_uid and quiz_id = p_quiz_id and created_at > now() - interval '1 day';
  if v_recent >= 20 then
    raise exception 'Too many attempts today' using errcode = 'P0001';
  end if;

  select count(*),
         count(*) filter (where k.question_id is null),
         count(*) filter (where (p_answers ->> qq.id::text) = k.correct_option_id)
    into v_total, v_missing, v_correct
    from public.quiz_questions qq
    left join public.quiz_question_keys k on k.question_id = qq.id
   where qq.quiz_id = p_quiz_id;
  if v_total = 0 or v_missing > 0 then
    raise exception 'Quiz is not ready' using errcode = 'P0002';
  end if;

  v_score  := round(100.0 * v_correct / v_total)::smallint;
  v_passed := v_score >= v_pass;

  begin
    insert into public.quiz_attempts (user_id, quiz_id, correct_count, total_count, score_percent, passed, answers, client_attempt_id, source)
    values (v_uid, p_quiz_id, v_correct, v_total, v_score, v_passed, p_answers, p_client_attempt_id, p_source)
    returning id into v_attempt;
  exception when unique_violation then
    -- Concurrent duplicate of the same client attempt: return the winner.
    select * into v_existing from public.quiz_attempts
     where user_id = v_uid and client_attempt_id = p_client_attempt_id;
    return jsonb_build_object(
      'attempt_id', v_existing.id, 'correct_count', v_existing.correct_count,
      'total_count', v_existing.total_count, 'score_percent', v_existing.score_percent,
      'passed', v_existing.passed, 'xp_awarded', 0, 'replayed', true,
      'review', private.quiz_review(v_existing.quiz_id, v_existing.answers));
  end;

  -- Feed the spaced-repetition notebook with every answered question.
  for v_row in
    select qq.id as question_id, (p_answers ->> qq.id::text) = k.correct_option_id as correct
      from public.quiz_questions qq
      join public.quiz_question_keys k on k.question_id = qq.id
     where qq.quiz_id = p_quiz_id and p_answers ? qq.id::text
  loop
    perform private.schedule_review(v_uid, v_row.question_id, coalesce(v_row.correct, false));
  end loop;

  perform private.record_activity(v_uid, 0);
  if v_passed then
    v_xp := private.award_xp(v_uid, 'quiz_passed', p_quiz_id, 30);
  end if;

  return jsonb_build_object(
    'attempt_id', v_attempt, 'correct_count', v_correct, 'total_count', v_total,
    'score_percent', v_score, 'passed', v_passed, 'pass_percent', v_pass,
    'xp_awarded', v_xp, 'replayed', false,
    'review', private.quiz_review(p_quiz_id, p_answers));
end;
$$;
revoke all on function public.submit_quiz_attempt_v2(uuid, jsonb, uuid, text) from public, anon;
grant execute on function public.submit_quiz_attempt_v2(uuid, jsonb, uuid, text) to authenticated;

-- Keep the v1 RPC (used by the currently deployed web build) but route it
-- through the hardened implementation: validation, rate limit, XP, reviews.
create or replace function public.submit_quiz_attempt(p_quiz_id uuid, p_answers jsonb)
returns jsonb language sql security definer set search_path = '' as $$
  select public.submit_quiz_attempt_v2(p_quiz_id, p_answers, null, 'online');
$$;
revoke all on function public.submit_quiz_attempt(uuid, jsonb) from public, anon;
grant execute on function public.submit_quiz_attempt(uuid, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 2b. Review session RPCs
-- -----------------------------------------------------------------------------
-- Due cards for the signed-in learner. SECURITY INVOKER: RLS on review_cards
-- and quiz_questions does the filtering; answer keys are not touched.
create or replace function public.get_due_reviews(p_limit integer default 20)
returns table (question_id uuid, quiz_id uuid, prompt_bn text, options jsonb, box smallint, due_at timestamptz, lapses integer)
language sql stable security invoker set search_path = '' as $$
  select rc.question_id, qq.quiz_id, qq.prompt_bn, qq.options, rc.box, rc.due_at, rc.lapses
    from public.review_cards rc
    join public.quiz_questions qq on qq.id = rc.question_id
   where rc.user_id = (select auth.uid()) and rc.due_at <= now()
   order by rc.box asc, rc.due_at asc
   limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;
revoke all on function public.get_due_reviews(integer) from public, anon;
grant execute on function public.get_due_reviews(integer) to authenticated;

-- Grade one review answer. Only works for the caller's own DUE card, so it
-- cannot be used as an answer-key oracle for unseen questions.
create or replace function public.answer_review(p_question_id uuid, p_option_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := (select auth.uid());
  v_card    public.review_cards%rowtype;
  v_key     public.quiz_question_keys%rowtype;
  v_correct boolean;
  v_box     smallint;
  v_xp      integer := 0;
begin
  if v_uid is null then
    raise exception 'Sign in required' using errcode = '28000';
  end if;
  if p_option_id is null or char_length(p_option_id) not between 1 and 16 then
    raise exception 'Invalid option id' using errcode = '22023';
  end if;
  select * into v_card from public.review_cards
   where user_id = v_uid and question_id = p_question_id for update;
  if not found then
    raise exception 'Review card not found' using errcode = 'P0002';
  end if;
  if v_card.due_at > now() then
    raise exception 'Review card is not due yet' using errcode = 'P0001';
  end if;
  select * into v_key from public.quiz_question_keys where question_id = p_question_id;
  if not found then
    raise exception 'Question is not ready' using errcode = 'P0002';
  end if;

  v_correct := v_key.correct_option_id = p_option_id;
  v_box := private.schedule_review(v_uid, p_question_id, v_correct);
  perform private.record_activity(v_uid, 0);
  if v_correct and v_box = 6 then
    v_xp := private.award_xp(v_uid, 'review_mastered', p_question_id, 15);
  end if;

  return jsonb_build_object(
    'question_id', p_question_id, 'is_correct', v_correct,
    'correct_option_id', v_key.correct_option_id, 'explanation_bn', v_key.explanation_bn,
    'box', v_box,
    'next_due_at', (select due_at from public.review_cards where user_id = v_uid and question_id = p_question_id),
    'xp_awarded', v_xp);
end;
$$;
revoke all on function public.answer_review(uuid, text) from public, anon;
grant execute on function public.answer_review(uuid, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. Server-side lesson completion
-- -----------------------------------------------------------------------------
-- SECURITY INVOKER: RLS on lesson_progress/course_progress scopes every write
-- to the caller. The percentage is derived from published lessons in the DB.
create or replace function public.complete_lesson(p_lesson_id uuid, p_seconds_spent integer default 0)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_uid     uuid := (select auth.uid());
  v_course  uuid;
  v_total   integer;
  v_done    integer;
  v_percent smallint;
  v_seconds integer := greatest(0, least(coalesce(p_seconds_spent, 0), 4 * 3600));
begin
  if v_uid is null then
    raise exception 'Sign in required' using errcode = '28000';
  end if;
  select l.course_id into v_course
    from public.lessons l join public.courses c on c.id = l.course_id
   where l.id = p_lesson_id and l.status = 'published' and c.status = 'published';
  if not found then
    raise exception 'Lesson not available' using errcode = 'P0002';
  end if;

  insert into public.lesson_progress as lp (user_id, lesson_id, completed_at, seconds_spent)
  values (v_uid, p_lesson_id, now(), v_seconds)
  on conflict (user_id, lesson_id) do update
     set completed_at = coalesce(lp.completed_at, excluded.completed_at),
         seconds_spent = greatest(lp.seconds_spent, excluded.seconds_spent);

  select count(*) into v_total from public.lessons where course_id = v_course and status = 'published';
  select count(*) into v_done
    from public.lesson_progress lp join public.lessons l on l.id = lp.lesson_id
   where lp.user_id = v_uid and l.course_id = v_course and l.status = 'published' and lp.completed_at is not null;
  v_percent := least(100, round(100.0 * v_done / greatest(v_total, 1)))::smallint;

  insert into public.enrollments (user_id, course_id) values (v_uid, v_course)
  on conflict do nothing;
  insert into public.course_progress as cp (user_id, course_id, progress_percent, completed_at, updated_at)
  values (v_uid, v_course, v_percent, case when v_percent = 100 then now() end, now())
  on conflict (user_id, course_id) do update
     set progress_percent = excluded.progress_percent,
         completed_at = case when excluded.progress_percent = 100 then coalesce(cp.completed_at, now()) end,
         updated_at = now();

  return jsonb_build_object('lesson_id', p_lesson_id, 'course_id', v_course,
    'completed_lessons', v_done, 'total_lessons', v_total, 'progress_percent', v_percent);
end;
$$;
revoke all on function public.complete_lesson(uuid, integer) from public, anon;
grant execute on function public.complete_lesson(uuid, integer) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Offline course bundles
-- -----------------------------------------------------------------------------
-- Deterministic content version: changes whenever any course/lesson/quiz/
-- question row of the course changes, is added, or is removed.
create or replace function private.course_content_version(p_course_id uuid)
returns text language sql stable security invoker set search_path = '' as $$
  select md5(concat_ws('|',
    (select updated_at::text from public.courses where id = p_course_id),
    (select count(*) || ':' || coalesce(max(updated_at)::text, '') from public.lessons where course_id = p_course_id and status = 'published'),
    (select count(*) || ':' || coalesce(max(updated_at)::text, '') from public.quizzes where course_id = p_course_id and status = 'published'),
    (select count(*) || ':' || coalesce(max(qq.created_at)::text, '') || ':' || coalesce(sum(length(qq.prompt_bn) + length(qq.options::text)), 0)
       from public.quiz_questions qq join public.quizzes q on q.id = qq.quiz_id
      where q.course_id = p_course_id and q.status = 'published')
  ));
$$;
grant execute on function private.course_content_version(uuid) to anon, authenticated;

-- Whole course (lessons + quizzes + questions, never keys) in one round trip.
create or replace function public.get_course_bundle(p_course_slug text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'schema', 1,
    'version', private.course_content_version(c.id),
    'generated_at', now(),
    'course', jsonb_build_object('id', c.id, 'slug', c.slug, 'title_bn', c.title_bn, 'title_en', c.title_en,
                                 'subject', c.subject, 'subject_code', c.subject_code,
                                 'grade_level', c.grade_level, 'description', c.description),
    'lessons', coalesce((select jsonb_agg(jsonb_build_object(
                  'id', l.id, 'slug', l.slug, 'title_bn', l.title_bn, 'title_en', l.title_en,
                  'body_markdown', l.body_markdown, 'sort_order', l.sort_order,
                  'chapter_id', l.chapter_id, 'estimated_minutes', l.estimated_minutes) order by l.sort_order, l.id)
                from public.lessons l where l.course_id = c.id and l.status = 'published'), '[]'::jsonb),
    'quizzes', coalesce((select jsonb_agg(jsonb_build_object(
                  'id', q.id, 'lesson_id', q.lesson_id, 'title_bn', q.title_bn, 'title_en', q.title_en,
                  'pass_percent', q.pass_percent,
                  'questions', coalesce((select jsonb_agg(jsonb_build_object(
                                  'id', qq.id, 'prompt_bn', qq.prompt_bn, 'options', qq.options,
                                  'sort_order', qq.sort_order) order by qq.sort_order, qq.id)
                               from public.quiz_questions qq where qq.quiz_id = q.id), '[]'::jsonb)
                ) order by q.created_at, q.id)
                from public.quizzes q where q.course_id = c.id and q.status = 'published'), '[]'::jsonb)
  )
  from public.courses c
  where c.slug = p_course_slug and c.status = 'published';
$$;
grant execute on function public.get_course_bundle(text) to anon, authenticated;

-- Cheap update check for every downloaded course (one request, ~40 bytes/course).
create or replace function public.get_bundle_versions()
returns table (slug text, version text)
language sql stable security invoker set search_path = '' as $$
  select c.slug, private.course_content_version(c.id)
    from public.courses c where c.status = 'published' order by c.slug;
$$;
grant execute on function public.get_bundle_versions() to anon, authenticated;

-- Learner dashboard summary in one call (XP, streak, badges, due reviews).
create or replace function public.my_learning_summary()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'xp', coalesce(s.xp, 0),
    'current_streak', coalesce(s.current_streak, 0),
    'longest_streak', coalesce(s.longest_streak, 0),
    'last_activity_date', s.last_activity_date,
    'badges', coalesce((select jsonb_agg(ub.badge_code order by ub.awarded_at) from public.user_badges ub where ub.user_id = (select auth.uid())), '[]'::jsonb),
    'due_reviews', (select count(*) from public.review_cards rc where rc.user_id = (select auth.uid()) and rc.due_at <= now()),
    'total_review_cards', (select count(*) from public.review_cards rc where rc.user_id = (select auth.uid())),
    'mastered_cards', (select count(*) from public.review_cards rc where rc.user_id = (select auth.uid()) and rc.box = 6),
    'quiz_attempts', (select count(*) from public.quiz_attempts qa where qa.user_id = (select auth.uid()))
  )
  from (select 1) one
  left join public.user_stats s on s.user_id = (select auth.uid());
$$;
revoke all on function public.my_learning_summary() from public, anon;
grant execute on function public.my_learning_summary() to authenticated;

-- -----------------------------------------------------------------------------
-- 6. Advisor fixes (auth_rls_initplan)
-- -----------------------------------------------------------------------------
do $fix$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'subscriptions' and policyname = 'Users can read own subscriptions') then
    alter policy "Users can read own subscriptions" on public.subscriptions using ((select auth.uid()) = user_id);
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'payment_orders' and policyname = 'Users can read own payment orders') then
    alter policy "Users can read own payment orders" on public.payment_orders using ((select auth.uid()) = user_id);
  end if;
end;
$fix$;

-- -----------------------------------------------------------------------------
-- Self-verification: abort the migration if the seed or wiring is incomplete.
-- -----------------------------------------------------------------------------
do $verify$
declare a int; b int; c int; d int;
begin
  select count(*) into a from public.curriculum_subjects;
  select count(*) into b from public.curriculum_chapters where syllabus_year = 2026;
  select count(*) into c from public.lessons l join public.courses co on co.id = l.course_id
   where co.slug = 'force-and-motion' and l.chapter_id is not null;
  select jsonb_array_length(public.get_course_bundle('force-and-motion') -> 'quizzes') into d;
  if a < 8 or b < 50 or c < 3 or d <> 3 then
    raise exception 'Phase 1 verification failed: subjects %, chapters %, linked physics lessons %, bundle quizzes %', a, b, c, d;
  end if;
end;
$verify$;
