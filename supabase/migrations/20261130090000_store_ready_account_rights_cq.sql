-- Store readiness + learner data rights + creative-question (সৃজনশীল) practice.
--
-- 1. public.delete_my_account(p_confirm)  — real, irreversible deletion of the
--    caller's auth user. Every learner table references auth.users with
--    ON DELETE CASCADE (reviewer columns are ON DELETE SET NULL), so one delete
--    removes all personal data. Google Play requires in-app + web deletion;
--    Apple requires in-app initiation. Defence in depth: the caller must have
--    authenticated (password/OTP/OAuth) within the last 15 minutes, proven by the
--    `amr` timestamps inside the JWT (token refreshes do NOT renew them), and
--    must pass the literal confirmation word.
-- 2. public.export_my_data()     — access/portability right (Bangladesh Personal
--    Data Protection Act 2026): everything we store about the caller as JSON.
-- 3. public.delete_my_ai_history() — erase AI tutor / speaking chats only.
-- 4. public.creative_questions   — SSC CQ bank (stimulus + ক/খ/গ/ঘ parts with
--    marking points), readable by everyone when published, no client writes.

-- ---------------------------------------------------------------------------
-- 1. Account deletion
-- ---------------------------------------------------------------------------
create or replace function private.recent_auth_seconds() returns bigint
language sql stable set search_path = '' as $$
  -- Seconds since the most recent authentication event recorded in the JWT.
  select extract(epoch from now())::bigint - max((x->>'timestamp')::bigint)
    from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) x
   where (x->>'timestamp') ~ '^\d{9,11}$'
$$;
revoke all on function private.recent_auth_seconds() from public, anon, authenticated;

create or replace function public.delete_my_account(p_confirm text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_age bigint;
  v_rows integer;
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if p_confirm is distinct from 'DELETE' then
    raise exception 'confirmation_mismatch' using errcode = '22023';
  end if;
  v_age := private.recent_auth_seconds();
  if v_age is null or v_age > 900 then
    raise exception 'reauth_required' using errcode = '42501';
  end if;
  delete from auth.users where id = v_uid;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'not_found' using errcode = 'P0002'; end if;
  return jsonb_build_object('deleted', true, 'at', now());
end $$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
comment on function public.delete_my_account(text) is
  'Irreversibly deletes the caller (auth.users row + all cascading learner data). Requires p_confirm = ''DELETE'' and an authentication event in the last 15 minutes.';

-- ---------------------------------------------------------------------------
-- 2. Data export (one JSON document, caller only)
-- ---------------------------------------------------------------------------
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v jsonb;
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '42501'; end if;
  select jsonb_build_object(
    'format', 'dibasala-export-v1',
    'exported_at', now(),
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at)
                  from auth.users u where u.id = v_uid),
    'profile', (select to_jsonb(p) from public.profiles p where p.user_id = v_uid),
    'stats', (select to_jsonb(s) from public.user_stats s where s.user_id = v_uid),
    'enrollments', coalesce((select jsonb_agg(to_jsonb(t)) from public.enrollments t where t.user_id = v_uid), '[]'),
    'bookmarks', coalesce((select jsonb_agg(to_jsonb(t)) from public.bookmarks t where t.user_id = v_uid), '[]'),
    'course_progress', coalesce((select jsonb_agg(to_jsonb(t)) from public.course_progress t where t.user_id = v_uid), '[]'),
    'lesson_progress', coalesce((select jsonb_agg(to_jsonb(t)) from public.lesson_progress t where t.user_id = v_uid), '[]'),
    'lesson_notes', coalesce((select jsonb_agg(to_jsonb(t)) from public.lesson_notes t where t.user_id = v_uid), '[]'),
    'checklist', coalesce((select jsonb_agg(to_jsonb(t)) from public.learner_checklist t where t.user_id = v_uid), '[]'),
    'quiz_attempts', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.quiz_attempts t where t.user_id = v_uid), '[]'),
    'review_cards', coalesce((select jsonb_agg(to_jsonb(t)) from public.review_cards t where t.user_id = v_uid), '[]'),
    'xp_events', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.xp_events t where t.user_id = v_uid), '[]'),
    'badges', coalesce((select jsonb_agg(to_jsonb(t)) from public.user_badges t where t.user_id = v_uid), '[]'),
    'token_ledger', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.token_ledger t where t.user_id = v_uid), '[]'),
    'admission_mock_attempts', coalesce((select jsonb_agg(to_jsonb(t) order by t.started_at) from public.admission_mock_attempts t where t.user_id = v_uid), '[]'),
    'research_requests', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.research_requests t where t.user_id = v_uid), '[]'),
    'ai_conversations', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'conversation', to_jsonb(c),
                 'messages', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at) from public.ai_messages m where m.conversation_id = c.id), '[]'))
               order by c.created_at)
          from public.ai_conversations c where c.user_id = v_uid), '[]'),
    'ai_usage', coalesce((select jsonb_agg(to_jsonb(t)) from public.ai_usage_daily t where t.user_id = v_uid), '[]'),
    'subscriptions', coalesce((select jsonb_agg(to_jsonb(t)) from public.subscriptions t where t.user_id = v_uid), '[]')
  ) into v;
  return v;
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Delete AI chat history (tutor + speaking). Usage counters are kept so the
--    free daily limits cannot be reset by deleting history.
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_ai_history() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_n integer;
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '42501'; end if;
  delete from public.ai_conversations where user_id = v_uid;   -- ai_messages cascade
  get diagnostics v_n = row_count;
  return jsonb_build_object('deleted_conversations', v_n);
end $$;
revoke all on function public.delete_my_ai_history() from public, anon;
grant execute on function public.delete_my_ai_history() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Creative questions (সৃজনশীল প্রশ্ন)
-- ---------------------------------------------------------------------------
-- parts: [{"label":"ক","marks":1,"level_bn":"জ্ঞান","prompt_bn":"…","points_bn":["…"]}, …]
-- Science/BGS CQ: 4 parts ক১ খ২ গ৩ ঘ৪ = 10. Mathematics CQ: 3 parts ক২ খ৪ গ৪ = 10.
create or replace function private.cq_parts_valid(p jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  v_n integer; v_sum integer := 0; i integer; e jsonb;
  v_labels text[] := array['ক','খ','গ','ঘ'];
begin
  if p is null or jsonb_typeof(p) <> 'array' then return false; end if;
  v_n := jsonb_array_length(p);
  if v_n not in (3, 4) then return false; end if;
  for i in 0 .. v_n - 1 loop
    e := p->i;
    if jsonb_typeof(e) <> 'object' then return false; end if;
    if e->>'label' is distinct from v_labels[i + 1] then return false; end if;
    if jsonb_typeof(e->'marks') <> 'number' or (e->>'marks')::numeric not in (1, 2, 3, 4) then return false; end if;
    if char_length(coalesce(e->>'prompt_bn', '')) not between 5 and 600 then return false; end if;
    if jsonb_typeof(e->'points_bn') <> 'array' or jsonb_array_length(e->'points_bn') not between 1 and 8 then return false; end if;
    if exists (select 1 from jsonb_array_elements(e->'points_bn') x
                where jsonb_typeof(x) <> 'string' or char_length(x #>> '{}') not between 2 and 400) then return false; end if;
    v_sum := v_sum + (e->>'marks')::integer;
  end loop;
  -- marks must follow the board pattern for the part count
  if v_n = 4 and (p->0->>'marks', p->1->>'marks', p->2->>'marks', p->3->>'marks') <> ('1','2','3','4') then return false; end if;
  if v_n = 3 and (p->0->>'marks', p->1->>'marks', p->2->>'marks') <> ('2','4','4') then return false; end if;
  return v_sum = 10;
end $$;

create table if not exists public.creative_questions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,80}$'),
  subject_code text not null references public.curriculum_subjects(code) on delete cascade,
  chapter_no smallint not null check (chapter_no between 1 and 60),
  syllabus_year smallint not null default 2027 check (syllabus_year between 2020 and 2100),
  stem_bn text not null check (char_length(stem_bn) between 20 and 1500),
  parts jsonb not null check (private.cq_parts_valid(parts)),
  source_note text check (source_note is null or char_length(source_note) <= 300),
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (subject_code, chapter_no, syllabus_year)
    references public.curriculum_chapters (subject_code, chapter_no, syllabus_year) on delete cascade
);
create index if not exists creative_questions_chapter_idx
  on public.creative_questions (subject_code, syllabus_year, chapter_no, sort_order) where status = 'published';

alter table public.creative_questions enable row level security;
drop policy if exists "published creative questions are public" on public.creative_questions;
create policy "published creative questions are public" on public.creative_questions
  for select to anon, authenticated using (status = 'published');
revoke all on public.creative_questions from anon, authenticated;
grant select on public.creative_questions to anon, authenticated;

drop trigger if exists creative_questions_updated_at on public.creative_questions;
create trigger creative_questions_updated_at before update on public.creative_questions
  for each row execute function public.set_updated_at();

-- Seed: original practice CQs written to the NCTB chapter content (not board
-- questions). Every numeric answer below was worked twice by hand.
insert into public.creative_questions (slug, subject_code, chapter_no, stem_bn, parts, source_note, sort_order) values
('phy-1-vernier', 'ssc_physics', 1,
 'রিনা একটি স্লাইড ক্যালিপার্স দিয়ে একটি ধাতব দণ্ডের দৈর্ঘ্য মাপল। প্রধান স্কেল পাঠ ২.৩ সেমি, ভার্নিয়ার সমপাতন ৬ এবং যন্ত্রটির ভার্নিয়ার ধ্রুবক ০.০১ সেমি। যন্ত্রে কোনো যান্ত্রিক ত্রুটি নেই।',
 '[{"label":"ক","marks":1,"level_bn":"জ্ঞান","prompt_bn":"মৌলিক রাশি কাকে বলে?","points_bn":["যে সকল রাশি স্বাধীন, অন্য কোনো রাশির উপর নির্ভর করে না, সেগুলোই মৌলিক রাশি (যেমন: দৈর্ঘ্য, ভর, সময়)।"]},
   {"label":"খ","marks":2,"level_bn":"অনুধাবন","prompt_bn":"ভার্নিয়ার ধ্রুবক বলতে কী বোঝায়? ব্যাখ্যা করো।","points_bn":["প্রধান স্কেলের ক্ষুদ্রতম এক ঘরের দৈর্ঘ্য ও ভার্নিয়ার স্কেলের এক ঘরের দৈর্ঘ্যের পার্থক্যই ভার্নিয়ার ধ্রুবক।","এটি যন্ত্রটির সূক্ষ্মতা নির্দেশ করে; ধ্রুবক যত ছোট, মাপ তত সূক্ষ্ম।"]},
   {"label":"গ","marks":3,"level_bn":"প্রয়োগ","prompt_bn":"দণ্ডটির দৈর্ঘ্য নির্ণয় করো।","points_bn":["সূত্র: দৈর্ঘ্য L = M + V × VC","মান বসানো: L = ২.৩ + ৬ × ০.০১","উত্তর: L = ২.৩৬ সেমি"]},
   {"label":"ঘ","marks":4,"level_bn":"উচ্চতর দক্ষতা","prompt_bn":"দণ্ডটির দৈর্ঘ্য মাপতে মিটার স্কেলের বদলে স্লাইড ক্যালিপার্স ব্যবহার করা কেন যুক্তিযুক্ত — বিশ্লেষণ করো।","points_bn":["মিটার স্কেলের ক্ষুদ্রতম মাপ ১ মিমি = ০.১ সেমি, তাই এটি দিয়ে ২.৩৬ সেমির শেষ অঙ্কটি মাপা যায় না।","স্লাইড ক্যালিপার্সের ভার্নিয়ার ধ্রুবক ০.০১ সেমি — মিটার স্কেলের চেয়ে ১০ গুণ সূক্ষ্ম।","ফলে পাঠের আপেক্ষিক ত্রুটি কমে এবং মাপ নির্ভুল হয়।","সিদ্ধান্ত: ছোট দৈর্ঘ্যের নির্ভুল মাপের জন্য স্লাইড ক্যালিপার্সই উপযুক্ত।"]}]',
 'DIBASALA অনুশীলন প্রশ্ন · NCTB পদার্থবিজ্ঞান অধ্যায় ১', 1),
('phy-2-car-accel', 'ssc_physics', 2,
 'একটি গাড়ি স্থির অবস্থা থেকে যাত্রা শুরু করে সমত্বরণে চলে ১০ সেকেন্ডে ২০ মি/সে বেগ অর্জন করল। এরপর গাড়িটি ওই সমবেগে আরও ২০ সেকেন্ড চলল।',
 '[{"label":"ক","marks":1,"level_bn":"জ্ঞান","prompt_bn":"ত্বরণ কাকে বলে?","points_bn":["সময়ের সাথে বস্তুর বেগ বৃদ্ধির হারকে ত্বরণ বলে।"]},
   {"label":"খ","marks":2,"level_bn":"অনুধাবন","prompt_bn":"সকল গতিই আপেক্ষিক — ব্যাখ্যা করো।","points_bn":["কোনো বস্তু গতিশীল না স্থির তা নির্ভর করে প্রসঙ্গ কাঠামোর উপর।","যেমন: চলন্ত বাসের যাত্রী বাসের সাপেক্ষে স্থির কিন্তু রাস্তার সাপেক্ষে গতিশীল; পরম স্থির কোনো প্রসঙ্গ বিন্দু নেই।"]},
   {"label":"গ","marks":3,"level_bn":"প্রয়োগ","prompt_bn":"গাড়িটির ত্বরণ নির্ণয় করো।","points_bn":["সূত্র: a = (v − u) / t","মান বসানো: a = (২০ − ০) / ১০","উত্তর: a = ২ মি/সে²"]},
   {"label":"ঘ","marks":4,"level_bn":"উচ্চতর দক্ষতা","prompt_bn":"প্রথম ১০ সেকেন্ডে ও পরের ২০ সেকেন্ডে অতিক্রান্ত দূরত্বের তুলনা করো।","points_bn":["প্রথম ১০ সে: s₁ = ut + ½at² = ০ + ½ × ২ × ১০² = ১০০ মি","পরের ২০ সে (সমবেগ): s₂ = vt = ২০ × ২০ = ৪০০ মি","s₁ : s₂ = ১০০ : ৪০০ = ১ : ৪","সিদ্ধান্ত: পরের ২০ সেকেন্ডে গাড়িটি ৪ গুণ বেশি দূরত্ব অতিক্রম করে।"]}]',
 'DIBASALA অনুশীলন প্রশ্ন · NCTB পদার্থবিজ্ঞান অধ্যায় ২', 1),
('phy-2-free-fall', 'ssc_physics', 2,
 '৮০ মিটার উঁচু একটি দালানের ছাদ থেকে একটি পাথর ছেড়ে দেওয়া হলো (আদিবেগ শূন্য)। বাতাসের বাধা উপেক্ষা করো এবং g = ৯.৮ মি/সে² ধরো।',
 '[{"label":"ক","marks":1,"level_bn":"জ্ঞান","prompt_bn":"মুক্তভাবে পড়ন্ত বস্তু কাকে বলে?","points_bn":["কোনো বাধা ছাড়া শুধু অভিকর্ষের প্রভাবে উপর থেকে নিচে পড়া বস্তুকে মুক্তভাবে পড়ন্ত বস্তু বলে।"]},
   {"label":"খ","marks":2,"level_bn":"অনুধাবন","prompt_bn":"বায়ুশূন্য স্থানে একটি পালক ও একটি পাথর একসাথে ছেড়ে দিলে একই সময়ে মাটিতে পড়ে কেন?","points_bn":["পড়ন্ত বস্তুর প্রথম সূত্র অনুযায়ী বাধাহীন পথে সব বস্তুর ত্বরণ g সমান, ভরের উপর নির্ভর করে না।","বায়ু না থাকায় পালকের উপর বাধা নেই, তাই সমান সময়ে সমান দূরত্ব অতিক্রম করে।"]},
   {"label":"গ","marks":3,"level_bn":"প্রয়োগ","prompt_bn":"পাথরটি মাটিতে পৌঁছাতে কত সময় লাগবে?","points_bn":["সূত্র: h = ½gt² ⇒ t = √(২h/g)","মান বসানো: t = √(২ × ৮০ / ৯.৮) = √১৬.৩৩","উত্তর: t ≈ ৪.০৪ সেকেন্ড"]},
   {"label":"ঘ","marks":4,"level_bn":"উচ্চতর দক্ষতা","prompt_bn":"মাটি স্পর্শের মুহূর্তের বেগ এবং অর্ধেক উচ্চতা অতিক্রমের মুহূর্তের বেগ কি অর্ধেক-অর্ধেক? গাণিতিকভাবে বিশ্লেষণ করো।","points_bn":["মাটিতে: v = √(২gh) = √(২ × ৯.৮ × ৮০) = √১৫৬৮ ≈ ৩৯.৬ মি/সে","৪০ মি পড়ার পর: v′ = √(২ × ৯.৮ × ৪০) = √৭৮৪ = ২৮ মি/সে","v′ / v = ১/√২ ≈ ০.৭০৭, অর্থাৎ অর্ধেক নয়","কারণ বেগ উচ্চতার বর্গমূলের সমানুপাতিক (v ∝ √h)।"]}]',
 'DIBASALA অনুশীলন প্রশ্ন · NCTB পদার্থবিজ্ঞান অধ্যায় ২', 2),
('phy-3-force-momentum', 'ssc_physics', 3,
 '৫০০ কেজি ভরের একটি স্থির গাড়ির উপর ১০০০ নিউটন বল ১০ সেকেন্ড ধরে ক্রিয়া করল। ঘর্ষণ উপেক্ষা করো।',
 '[{"label":"ক","marks":1,"level_bn":"জ্ঞান","prompt_bn":"জড়তা কাকে বলে?","points_bn":["বস্তু যে অবস্থায় আছে (স্থির বা গতিশীল) সেই অবস্থায় থাকতে চাওয়ার প্রবণতাকে জড়তা বলে।"]},
   {"label":"খ","marks":2,"level_bn":"অনুধাবন","prompt_bn":"চলন্ত বাস হঠাৎ থামলে যাত্রীরা সামনের দিকে ঝুঁকে পড়েন কেন?","points_bn":["বাস থামলে যাত্রীর শরীরের নিচের অংশ বাসের সাথে থেমে যায়।","কিন্তু গতি জড়তার কারণে উপরের অংশ সামনে চলতে চায়, তাই যাত্রী সামনে ঝুঁকে পড়েন।"]},
   {"label":"গ","marks":3,"level_bn":"প্রয়োগ","prompt_bn":"গাড়িটির ত্বরণ ও ১০ সেকেন্ড পরের বেগ নির্ণয় করো।","points_bn":["a = F/m = ১০০০ / ৫০০ = ২ মি/সে²","v = u + at = ০ + ২ × ১০","উত্তর: v = ২০ মি/সে"]},
   {"label":"ঘ","marks":4,"level_bn":"উচ্চতর দক্ষতা","prompt_bn":"একই বল একই সময় ১০০০ কেজি ভরের গাড়িতে প্রয়োগ করলে ভরবেগের পরিবর্তন ও শেষ বেগের কী পরিবর্তন হবে — বিশ্লেষণ করো।","points_bn":["ভরবেগের পরিবর্তন = বলের ঘাত = F × t = ১০০০ × ১০ = ১০,০০০ কেজি·মি/সে — দুই ক্ষেত্রেই সমান।","১০০০ কেজির গাড়ির শেষ বেগ v = Ft/m = ১০,০০০/১০০০ = ১০ মি/সে।","ভর দ্বিগুণ হওয়ায় বেগ অর্ধেক (২০ থেকে ১০ মি/সে) হয়।","সিদ্ধান্ত: ভরবেগের পরিবর্তন বল ও সময়ের উপর নির্ভর করে, ভরের উপর নয়।"]}]',
 'DIBASALA অনুশীলন প্রশ্ন · NCTB পদার্থবিজ্ঞান অধ্যায় ৩', 1),
('phy-4-stairs-power', 'ssc_physics', 4,
 '৫০ কেজি ভরের একজন ছাত্র ১০ সেকেন্ডে ৩ মিটার উঁচু সিঁড়ি বেয়ে উঠল। g = ৯.৮ মি/সে² ধরো।',
 '[{"label":"ক","marks":1,"level_bn":"জ্ঞান","prompt_bn":"ক্ষমতা কাকে বলে?","points_bn":["কাজ করার হারকে ক্ষমতা বলে; অর্থাৎ একক সময়ে সম্পাদিত কাজই ক্ষমতা।"]},
   {"label":"খ","marks":2,"level_bn":"অনুধাবন","prompt_bn":"কাজ ও শক্তির একক একই কেন — ব্যাখ্যা করো।","points_bn":["কাজ করার সামর্থ্যই শক্তি; কোনো বস্তু যতটুকু কাজ করে ততটুকু শক্তি রূপান্তরিত হয়।","তাই দুটিই একই রাশিতে মাপা হয় এবং উভয়ের SI একক জুল (J)।"]},
   {"label":"গ","marks":3,"level_bn":"প্রয়োগ","prompt_bn":"ছাত্রটির ক্ষমতা নির্ণয় করো।","points_bn":["কাজ W = mgh = ৫০ × ৯.৮ × ৩ = ১৪৭০ জুল","ক্ষমতা P = W/t = ১৪৭০ / ১০","উত্তর: P = ১৪৭ ওয়াট"]},
   {"label":"ঘ","marks":4,"level_bn":"উচ্চতর দক্ষতা","prompt_bn":"ছাত্রটি একই সিঁড়ি ৫ সেকেন্ডে উঠলে কাজ ও ক্ষমতার কী পরিবর্তন হবে — বিশ্লেষণ করো।","points_bn":["কাজ W = mgh সময়ের উপর নির্ভর করে না, তাই কাজ একই থাকে: ১৪৭০ জুল।","নতুন ক্ষমতা P′ = ১৪৭০ / ৫ = ২৯৪ ওয়াট।","সময় অর্ধেক হওয়ায় ক্ষমতা দ্বিগুণ (১৪৭ থেকে ২৯৪ ওয়াট)।","সিদ্ধান্ত: দ্রুত কাজ করলে কাজের পরিমাণ নয়, ক্ষমতা বাড়ে।"]}]',
 'DIBASALA অনুশীলন প্রশ্ন · NCTB পদার্থবিজ্ঞান অধ্যায় ৪', 1),
('chem-6-caco3-mole', 'ssc_chemistry', 6,
 '১০ গ্রাম বিশুদ্ধ ক্যালসিয়াম কার্বনেটকে (CaCO₃) তাপ দেওয়া হলো: CaCO₃ → CaO + CO₂। (Ca = ৪০, C = ১২, O = ১৬; STP তে ১ মোল গ্যাসের আয়তন ২২.৪ লিটার)',
 '[{"label":"ক","marks":1,"level_bn":"জ্ঞান","prompt_bn":"মোল কাকে বলে?","points_bn":["কোনো পদার্থের যে পরিমাণে অ্যাভোগাড্রো সংখ্যক (৬.০২২ × ১০²³টি) কণা থাকে, তাকে ঐ পদার্থের এক মোল বলে।"]},
   {"label":"খ","marks":2,"level_bn":"অনুধাবন","prompt_bn":"CO₂ এর মোলার ভর ৪৪ গ্রাম/মোল — ব্যাখ্যা করো।","points_bn":["CO₂ অণুতে ১টি C ও ২টি O পরমাণু আছে।","আণবিক ভর = ১২ + ২ × ১৬ = ৪৪; তাই ১ মোল CO₂ এর ভর ৪৪ গ্রাম।"]},
   {"label":"গ","marks":3,"level_bn":"প্রয়োগ","prompt_bn":"উৎপন্ন CO₂ এর ভর নির্ণয় করো।","points_bn":["CaCO₃ এর মোলার ভর = ৪০ + ১২ + ৩ × ১৬ = ১০০ গ্রাম/মোল","১০ গ্রাম CaCO₃ = ১০/১০০ = ০.১ মোল ⇒ ০.১ মোল CO₂ উৎপন্ন হয়","CO₂ এর ভর = ০.১ × ৪৪ = ৪.৪ গ্রাম"]},
   {"label":"ঘ","marks":4,"level_bn":"উচ্চতর দক্ষতা","prompt_bn":"উৎপন্ন CO₂ এর অণুর সংখ্যা ও STP তে আয়তন নির্ণয় করে বিশ্লেষণ করো।","points_bn":["উৎপন্ন CO₂ = ০.১ মোল (সমীকরণে ১:১ মোল অনুপাত)।","অণুর সংখ্যা = ০.১ × ৬.০২২ × ১০²³ = ৬.০২২ × ১০²² টি","STP তে আয়তন = ০.১ × ২২.৪ = ২.২৪ লিটার","সিদ্ধান্ত: মোল ধারণা দিয়ে ভর, কণার সংখ্যা ও গ্যাসের আয়তন একে অপরে রূপান্তর করা যায়।"]}]',
 'DIBASALA অনুশীলন প্রশ্ন · NCTB রসায়ন অধ্যায় ৬', 1),
('math-3-identities', 'ssc_math', 3,
 'যদি a + b = ৫ এবং ab = ৬ হয়, তবে নিচের প্রশ্নগুলোর উত্তর দাও।',
 '[{"label":"ক","marks":2,"level_bn":"জ্ঞান ও অনুধাবন","prompt_bn":"a² + b² এর মান নির্ণয় করো।","points_bn":["a² + b² = (a + b)² − 2ab","= ৫² − ২ × ৬ = ২৫ − ১২ = ১৩"]},
   {"label":"খ","marks":4,"level_bn":"প্রয়োগ","prompt_bn":"a³ + b³ এর মান নির্ণয় করো।","points_bn":["a³ + b³ = (a + b)³ − 3ab(a + b)","= ৫³ − ৩ × ৬ × ৫","= ১২৫ − ৯০ = ৩৫","যাচাই: a = ২, b = ৩ হলে ৮ + ২৭ = ৩৫ ✓"]},
   {"label":"গ","marks":4,"level_bn":"উচ্চতর দক্ষতা","prompt_bn":"(a − b)² এবং a⁴ + b⁴ এর মান নির্ণয় করো।","points_bn":["(a − b)² = (a + b)² − 4ab = ২৫ − ২৪ = ১","a⁴ + b⁴ = (a² + b²)² − 2a²b²","= ১৩² − ২ × ৬² = ১৬৯ − ৭২ = ৯৭","যাচাই: ২⁴ + ৩⁴ = ১৬ + ৮১ = ৯৭ ✓"]}]',
 'DIBASALA অনুশীলন প্রশ্ন · NCTB গণিত অধ্যায় ৩', 1),
('math-12-linear-pair', 'ssc_math', 12,
 'দুইটি সংখ্যার যোগফল ৩০। বড় সংখ্যাটি ছোট সংখ্যাটির দ্বিগুণ অপেক্ষা ৩ বেশি।',
 '[{"label":"ক","marks":2,"level_bn":"জ্ঞান ও অনুধাবন","prompt_bn":"বড় সংখ্যাটি x ও ছোট সংখ্যাটি y ধরে সমীকরণ জোট গঠন করো।","points_bn":["x + y = ৩০","x = 2y + ৩, অর্থাৎ x − 2y = ৩"]},
   {"label":"খ","marks":4,"level_bn":"প্রয়োগ","prompt_bn":"প্রতিস্থাপন পদ্ধতিতে সমীকরণ জোটটি সমাধান করো।","points_bn":["দ্বিতীয় সমীকরণ থেকে x = 2y + ৩ প্রথমটিতে বসাই: 2y + ৩ + y = ৩০","3y = ২৭ ⇒ y = ৯","x = ২ × ৯ + ৩ = ২১","নির্ণেয় সংখ্যা দুটি ২১ ও ৯ (যাচাই: ২১ + ৯ = ৩০ ✓)"]},
   {"label":"গ","marks":4,"level_bn":"উচ্চতর দক্ষতা","prompt_bn":"লেখচিত্রের সাহায্যে সমীকরণ জোটটির সমাধান যাচাই করো।","points_bn":["x + y = ৩০ রেখার তিনটি বিন্দু: (০, ৩০), (৩০, ০), (২১, ৯)","x − 2y = ৩ রেখার তিনটি বিন্দু: (৩, ০), (১১, ৪), (২১, ৯)","ছক কাগজে উপযুক্ত স্কেলে রেখা দুটি আঁকা","রেখা দুটি (২১, ৯) বিন্দুতে ছেদ করে ⇒ x = ২১, y = ৯ ✓"]}]',
 'DIBASALA অনুশীলন প্রশ্ন · NCTB গণিত অধ্যায় ১২', 1)
on conflict (slug) do nothing;
