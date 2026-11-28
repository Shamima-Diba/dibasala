-- ============================================================================
-- Unified curriculum, free research, university-admission prep, autopilot.
--
-- Sections
--   A. SSC 2027 curriculum completion (full syllabus) + Physics ch.13/14 fix
--   B. Global-standard links per chapter + free research directory + mastery
--   C. University admission: exam facts, MCQ bank, timed mocks, stats
--   D. Teacher review queue for AI-generated drafts (never auto-published)
--   E. Autopilot: runtime config, run log, shared secret, public health,
--      research refund hardening (per-user AI budget is refunded on
--      provider failure, never on safety blocks)
--   F. pg_cron + pg_net schedules
--
-- Every statement is idempotent so the migration can be dry-run inside
-- BEGIN ... ROLLBACK and re-applied safely.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- A. Curriculum completion
-- ---------------------------------------------------------------------------
-- SSC 2027 candidates sit the FULL revised syllabus. Earlier seeds only had
-- the 2026 short-syllabus chapters for most subjects. Sources (Udvash SSC
-- 2027 syllabus PDF, NCTB 2026 table-of-contents reproductions) are cited in
-- docs/CURRICULUM_SOURCES.md.
alter table public.curriculum_chapters
  add column if not exists review_note text
  check (review_note is null or char_length(review_note) <= 300);

insert into public.curriculum_chapters (subject_code, chapter_no, title_bn, title_en, in_short_syllabus, syllabus_year)
values
  ('ssc_chemistry', 1, 'রসায়নের ধারণা', 'Concepts of Chemistry', true, 2027),
  ('ssc_chemistry', 2, 'পদার্থের অবস্থা', 'States of Matter', true, 2027),
  ('ssc_chemistry', 8, 'রসায়ন ও শক্তি', 'Chemistry and Energy', true, 2027),
  ('ssc_chemistry', 9, 'এসিড-ক্ষারক সমতা', 'Acid-Base Balance', true, 2027),
  ('ssc_chemistry', 10, 'খনিজ সম্পদ: ধাতু-অধাতু', 'Mineral Resources: Metals and Non-metals', true, 2027),
  ('ssc_chemistry', 12, 'আমাদের জীবনে রসায়ন', 'Chemistry in Our Lives', true, 2027),
  ('ssc_biology', 5, 'খাদ্য, পুষ্টি এবং পরিপাক', 'Food, Nutrition and Digestion', true, 2027),
  ('ssc_biology', 6, 'জীবে পরিবহন', 'Transport in Organisms', true, 2027),
  ('ssc_biology', 7, 'গ্যাসীয় বিনিময়', 'Exchange of Gases', true, 2027),
  ('ssc_biology', 8, 'রেচন প্রক্রিয়া', 'Excretory System', true, 2027),
  ('ssc_biology', 9, 'দৃঢ়তা প্রদান ও চলন', 'Firmness and Locomotion', true, 2027),
  ('ssc_biology', 10, 'সমন্বয়', 'Coordination', true, 2027),
  ('ssc_biology', 14, 'জীবপ্রযুক্তি', 'Biotechnology', true, 2027),
  ('ssc_math', 1, 'বাস্তব সংখ্যা', 'Real Numbers', true, 2027),
  ('ssc_math', 4, 'সূচক ও লগারিদম', 'Exponents and Logarithms', true, 2027),
  ('ssc_math', 5, 'এক চলকবিশিষ্ট সমীকরণ', 'Equations in One Variable', true, 2027),
  ('ssc_math', 6, 'রেখা, কোণ ও ত্রিভুজ', 'Lines, Angles and Triangles', true, 2027),
  ('ssc_math', 10, 'দূরত্ব ও উচ্চতা', 'Distance and Height', true, 2027),
  ('ssc_math', 12, 'দুই চলকবিশিষ্ট সরল সহসমীকরণ', 'Simple Simultaneous Equations in Two Variables', true, 2027),
  ('ssc_math', 13, 'সসীম ধারা', 'Finite Series', true, 2027),
  ('ssc_math', 14, 'অনুপাত, সদৃশতা ও প্রতিসমতা', 'Ratio, Similarity and Symmetry', true, 2027),
  ('ssc_math', 15, 'ক্ষেত্রফল সম্পর্কিত উপপাদ্য ও সম্পাদ্য', 'Area-related Theorems and Constructions', true, 2027),
  ('ssc_higher_math', 1, 'সেট ও ফাংশন', 'Set and Function', true, 2027),
  ('ssc_higher_math', 3, 'জ্যামিতি', 'Geometry', true, 2027),
  ('ssc_higher_math', 4, 'জ্যামিতিক অঙ্কন', 'Geometric Constructions', true, 2027),
  ('ssc_higher_math', 5, 'সমীকরণ', 'Equations', true, 2027),
  ('ssc_higher_math', 6, 'অসমতা', 'Inequalities', true, 2027),
  ('ssc_higher_math', 11, 'স্থানাঙ্ক জ্যামিতি', 'Coordinate Geometry', true, 2027),
  ('ssc_higher_math', 13, 'ঘন জ্যামিতি', 'Solid Geometry', true, 2027),
  ('ssc_higher_math', 14, 'সম্ভাবনা', 'Probability', true, 2027),
  ('ssc_ict', 1, 'তথ্য ও যোগাযোগ প্রযুক্তি ও আমাদের বাংলাদেশ', 'ICT and Our Bangladesh', true, 2027),
  ('ssc_ict', 3, 'ইন্টারনেট ও ওয়েব পরিচিতি', 'Internet and Introduction to the Web', true, 2027),
  ('ssc_bgs', 1, 'পূর্ব বাংলার আন্দোলন ও জাতীয়তাবাদের উত্থান (১৯৪৭-১৯৭০)', 'Political Movements in East Bengal and the Rise of Nationalism (1947-1970)', true, 2027),
  ('ssc_bgs', 4, 'বাংলাদেশের ভূপ্রকৃতি ও জলবায়ু', 'Physiography and Climate of Bangladesh', true, 2027),
  ('ssc_bgs', 5, 'বাংলাদেশের নদ-নদী ও প্রাকৃতিক সম্পদ', 'Rivers and Natural Resources of Bangladesh', true, 2027),
  ('ssc_bgs', 7, 'বাংলাদেশ সরকারের বিভিন্ন অঙ্গ ও প্রশাসন ব্যবস্থা', 'Organs of Government and Administration of Bangladesh', true, 2027),
  ('ssc_bgs', 8, 'বাংলাদেশের গণতন্ত্র ও নির্বাচন ব্যবস্থা', 'Democracy and Election System of Bangladesh', true, 2027),
  ('ssc_bgs', 9, 'জাতিসংঘ ও বাংলাদেশ', 'The United Nations and Bangladesh', true, 2027),
  ('ssc_bgs', 12, 'বাংলাদেশ সরকারের অর্থ ও ব্যাংক ব্যবস্থা', 'Government Finance and Banking System of Bangladesh', true, 2027),
  ('ssc_bgs', 14, 'বাংলাদেশের সামাজিক পরিবর্তন', 'Social Change in Bangladesh', true, 2027),
  ('ssc_bgs', 15, 'বাংলাদেশের সামাজিক সমস্যা ও প্রতিকার', 'Social Problems of Bangladesh and Remedies', true, 2027)
on conflict (subject_code, chapter_no, syllabus_year) do nothing;

-- Physics (2027): the revised NCTB book lists 13 chapters, ch.13 being
-- "তেজস্ক্রিয়তা ও ইলেকট্রনিক্স". Several older guides still show 14. The
-- NCTB portal was unreachable (HTTP 502) at authoring time, so ch.14 is NOT
-- deleted; it is flagged for teacher verification instead.
update public.curriculum_chapters
   set title_bn = 'তেজস্ক্রিয়তা ও ইলেকট্রনিক্স', title_en = 'Radioactivity and Electronics'
 where subject_code = 'ssc_physics' and syllabus_year = 2027 and chapter_no = 13;
update public.curriculum_chapters
   set review_note = 'সংশোধিত ২০২৬ বইয়ে ১৩টি অধ্যায় দেখা যায়; এই অধ্যায়টি শিক্ষক যাচাই করছেন। / Revised 2026 book lists 13 chapters; teacher verification pending.'
 where subject_code = 'ssc_physics' and syllabus_year = 2027 and chapter_no = 14;

-- ---------------------------------------------------------------------------
-- B. Global links, free research directory, chapter mastery
-- ---------------------------------------------------------------------------
create table if not exists public.chapter_global_links (
  id uuid primary key default gen_random_uuid(),
  subject_code text not null references public.curriculum_subjects(code) on delete cascade,
  chapter_no smallint not null check (chapter_no between 1 and 60),
  provider text not null check (provider in ('wikipedia', 'phet', 'openstax', 'khan', 'other')),
  title text not null check (char_length(title) between 2 and 200),
  url text not null check (url ~ '^https://' and char_length(url) <= 500),
  lang text not null default 'en' check (lang in ('en', 'bn')),
  -- How the autopilot verifies it: wikipedia = REST summary API (true 404s),
  -- http = plain GET, manual = never auto-deactivated (bot-hostile sites).
  check_mode text not null default 'http' check (check_mode in ('wikipedia', 'http', 'manual')),
  active boolean not null default true,
  fail_count smallint not null default 0 check (fail_count >= 0),
  last_status smallint,
  last_checked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (subject_code, chapter_no, url)
);
create index if not exists chapter_global_links_check_idx on public.chapter_global_links (last_checked_at nulls first);
alter table public.chapter_global_links enable row level security;
drop policy if exists "anyone reads active links" on public.chapter_global_links;
create policy "anyone reads active links" on public.chapter_global_links
  for select to anon, authenticated using (active);
revoke all on public.chapter_global_links from anon, authenticated;
grant select on public.chapter_global_links to anon, authenticated;
grant select, update on public.chapter_global_links to service_role;

insert into public.chapter_global_links (subject_code, chapter_no, provider, title, url, lang, check_mode)
values
('ssc_physics',1,'wikipedia','Physical quantity','https://en.wikipedia.org/wiki/Physical_quantity','en','wikipedia'),
('ssc_physics',2,'wikipedia','Kinematics','https://en.wikipedia.org/wiki/Kinematics','en','wikipedia'),
('ssc_physics',3,'wikipedia','Newton''s laws of motion','https://en.wikipedia.org/wiki/Newton''s_laws_of_motion','en','wikipedia'),
('ssc_physics',4,'wikipedia','Conservation of energy','https://en.wikipedia.org/wiki/Conservation_of_energy','en','wikipedia'),
('ssc_physics',5,'wikipedia','Pressure','https://en.wikipedia.org/wiki/Pressure','en','wikipedia'),
('ssc_physics',6,'wikipedia','Thermal expansion','https://en.wikipedia.org/wiki/Thermal_expansion','en','wikipedia'),
('ssc_physics',7,'wikipedia','Sound','https://en.wikipedia.org/wiki/Sound','en','wikipedia'),
('ssc_physics',8,'wikipedia','Reflection (physics)','https://en.wikipedia.org/wiki/Reflection_(physics)','en','wikipedia'),
('ssc_physics',9,'wikipedia','Refraction','https://en.wikipedia.org/wiki/Refraction','en','wikipedia'),
('ssc_physics',10,'wikipedia','Electrostatics','https://en.wikipedia.org/wiki/Electrostatics','en','wikipedia'),
('ssc_physics',11,'wikipedia','Ohm''s law','https://en.wikipedia.org/wiki/Ohm''s_law','en','wikipedia'),
('ssc_physics',12,'wikipedia','Electromagnetic induction','https://en.wikipedia.org/wiki/Electromagnetic_induction','en','wikipedia'),
('ssc_physics',13,'wikipedia','Radioactive decay','https://en.wikipedia.org/wiki/Radioactive_decay','en','wikipedia'),
('ssc_physics',14,'wikipedia','Medical physics','https://en.wikipedia.org/wiki/Medical_physics','en','wikipedia'),
('ssc_chemistry',1,'wikipedia','Chemistry','https://en.wikipedia.org/wiki/Chemistry','en','wikipedia'),
('ssc_chemistry',2,'wikipedia','State of matter','https://en.wikipedia.org/wiki/State_of_matter','en','wikipedia'),
('ssc_chemistry',3,'wikipedia','Atom','https://en.wikipedia.org/wiki/Atom','en','wikipedia'),
('ssc_chemistry',4,'wikipedia','Periodic table','https://en.wikipedia.org/wiki/Periodic_table','en','wikipedia'),
('ssc_chemistry',5,'wikipedia','Chemical bond','https://en.wikipedia.org/wiki/Chemical_bond','en','wikipedia'),
('ssc_chemistry',6,'wikipedia','Mole (unit)','https://en.wikipedia.org/wiki/Mole_(unit)','en','wikipedia'),
('ssc_chemistry',7,'wikipedia','Chemical reaction','https://en.wikipedia.org/wiki/Chemical_reaction','en','wikipedia'),
('ssc_chemistry',8,'wikipedia','Electrochemistry','https://en.wikipedia.org/wiki/Electrochemistry','en','wikipedia'),
('ssc_chemistry',9,'wikipedia','PH','https://en.wikipedia.org/wiki/PH','en','wikipedia'),
('ssc_chemistry',10,'wikipedia','Extractive metallurgy','https://en.wikipedia.org/wiki/Extractive_metallurgy','en','wikipedia'),
('ssc_chemistry',11,'wikipedia','Hydrocarbon','https://en.wikipedia.org/wiki/Hydrocarbon','en','wikipedia'),
('ssc_chemistry',12,'wikipedia','Soap','https://en.wikipedia.org/wiki/Soap','en','wikipedia'),
('ssc_biology',1,'wikipedia','Taxonomy (biology)','https://en.wikipedia.org/wiki/Taxonomy_(biology)','en','wikipedia'),
('ssc_biology',2,'wikipedia','Cell (biology)','https://en.wikipedia.org/wiki/Cell_(biology)','en','wikipedia'),
('ssc_biology',3,'wikipedia','Mitosis','https://en.wikipedia.org/wiki/Mitosis','en','wikipedia'),
('ssc_biology',4,'wikipedia','Photosynthesis','https://en.wikipedia.org/wiki/Photosynthesis','en','wikipedia'),
('ssc_biology',5,'wikipedia','Human digestive system','https://en.wikipedia.org/wiki/Human_digestive_system','en','wikipedia'),
('ssc_biology',6,'wikipedia','Circulatory system','https://en.wikipedia.org/wiki/Circulatory_system','en','wikipedia'),
('ssc_biology',7,'wikipedia','Respiratory system','https://en.wikipedia.org/wiki/Respiratory_system','en','wikipedia'),
('ssc_biology',8,'wikipedia','Excretory system','https://en.wikipedia.org/wiki/Excretory_system','en','wikipedia'),
('ssc_biology',9,'wikipedia','Human skeleton','https://en.wikipedia.org/wiki/Human_skeleton','en','wikipedia'),
('ssc_biology',10,'wikipedia','Nervous system','https://en.wikipedia.org/wiki/Nervous_system','en','wikipedia'),
('ssc_biology',11,'wikipedia','Reproduction','https://en.wikipedia.org/wiki/Reproduction','en','wikipedia'),
('ssc_biology',12,'wikipedia','Heredity','https://en.wikipedia.org/wiki/Heredity','en','wikipedia'),
('ssc_biology',13,'wikipedia','Ecosystem','https://en.wikipedia.org/wiki/Ecosystem','en','wikipedia'),
('ssc_biology',14,'wikipedia','Biotechnology','https://en.wikipedia.org/wiki/Biotechnology','en','wikipedia'),
('ssc_math',1,'wikipedia','Real number','https://en.wikipedia.org/wiki/Real_number','en','wikipedia'),
('ssc_math',2,'wikipedia','Set (mathematics)','https://en.wikipedia.org/wiki/Set_(mathematics)','en','wikipedia'),
('ssc_math',3,'wikipedia','Factorization','https://en.wikipedia.org/wiki/Factorization','en','wikipedia'),
('ssc_math',4,'wikipedia','Logarithm','https://en.wikipedia.org/wiki/Logarithm','en','wikipedia'),
('ssc_math',5,'wikipedia','Linear equation','https://en.wikipedia.org/wiki/Linear_equation','en','wikipedia'),
('ssc_math',6,'wikipedia','Triangle','https://en.wikipedia.org/wiki/Triangle','en','wikipedia'),
('ssc_math',7,'wikipedia','Straightedge and compass construction','https://en.wikipedia.org/wiki/Straightedge_and_compass_construction','en','wikipedia'),
('ssc_math',8,'wikipedia','Circle','https://en.wikipedia.org/wiki/Circle','en','wikipedia'),
('ssc_math',9,'wikipedia','Trigonometric functions','https://en.wikipedia.org/wiki/Trigonometric_functions','en','wikipedia'),
('ssc_math',10,'wikipedia','Solution of triangles','https://en.wikipedia.org/wiki/Solution_of_triangles','en','wikipedia'),
('ssc_math',11,'wikipedia','Ratio','https://en.wikipedia.org/wiki/Ratio','en','wikipedia'),
('ssc_math',12,'wikipedia','System of linear equations','https://en.wikipedia.org/wiki/System_of_linear_equations','en','wikipedia'),
('ssc_math',13,'wikipedia','Arithmetic progression','https://en.wikipedia.org/wiki/Arithmetic_progression','en','wikipedia'),
('ssc_math',14,'wikipedia','Similarity (geometry)','https://en.wikipedia.org/wiki/Similarity_(geometry)','en','wikipedia'),
('ssc_math',15,'wikipedia','Pythagorean theorem','https://en.wikipedia.org/wiki/Pythagorean_theorem','en','wikipedia'),
('ssc_math',16,'wikipedia','Area','https://en.wikipedia.org/wiki/Area','en','wikipedia'),
('ssc_math',17,'wikipedia','Average','https://en.wikipedia.org/wiki/Average','en','wikipedia'),
('ssc_higher_math',1,'wikipedia','Function (mathematics)','https://en.wikipedia.org/wiki/Function_(mathematics)','en','wikipedia'),
('ssc_higher_math',2,'wikipedia','Polynomial remainder theorem','https://en.wikipedia.org/wiki/Polynomial_remainder_theorem','en','wikipedia'),
('ssc_higher_math',3,'wikipedia','Apollonius''s theorem','https://en.wikipedia.org/wiki/Apollonius''s_theorem','en','wikipedia'),
('ssc_higher_math',4,'wikipedia','Incircle and excircles','https://en.wikipedia.org/wiki/Incircle_and_excircles','en','wikipedia'),
('ssc_higher_math',5,'wikipedia','Quadratic equation','https://en.wikipedia.org/wiki/Quadratic_equation','en','wikipedia'),
('ssc_higher_math',6,'wikipedia','Inequality (mathematics)','https://en.wikipedia.org/wiki/Inequality_(mathematics)','en','wikipedia'),
('ssc_higher_math',7,'wikipedia','Geometric series','https://en.wikipedia.org/wiki/Geometric_series','en','wikipedia'),
('ssc_higher_math',8,'wikipedia','Radian','https://en.wikipedia.org/wiki/Radian','en','wikipedia'),
('ssc_higher_math',9,'wikipedia','Exponential function','https://en.wikipedia.org/wiki/Exponential_function','en','wikipedia'),
('ssc_higher_math',10,'wikipedia','Binomial theorem','https://en.wikipedia.org/wiki/Binomial_theorem','en','wikipedia'),
('ssc_higher_math',11,'wikipedia','Analytic geometry','https://en.wikipedia.org/wiki/Analytic_geometry','en','wikipedia'),
('ssc_higher_math',12,'wikipedia','Euclidean vector','https://en.wikipedia.org/wiki/Euclidean_vector','en','wikipedia'),
('ssc_higher_math',13,'wikipedia','Solid geometry','https://en.wikipedia.org/wiki/Solid_geometry','en','wikipedia'),
('ssc_higher_math',14,'wikipedia','Probability','https://en.wikipedia.org/wiki/Probability','en','wikipedia'),
('ssc_ict',1,'wikipedia','Information and communications technology','https://en.wikipedia.org/wiki/Information_and_communications_technology','en','wikipedia'),
('ssc_ict',2,'wikipedia','Computer security','https://en.wikipedia.org/wiki/Computer_security','en','wikipedia'),
('ssc_ict',3,'wikipedia','World Wide Web','https://en.wikipedia.org/wiki/World_Wide_Web','en','wikipedia'),
('ssc_ict',4,'wikipedia','Spreadsheet','https://en.wikipedia.org/wiki/Spreadsheet','en','wikipedia'),
('ssc_ict',5,'wikipedia','Multimedia','https://en.wikipedia.org/wiki/Multimedia','en','wikipedia'),
('ssc_ict',6,'wikipedia','Algorithm','https://en.wikipedia.org/wiki/Algorithm','en','wikipedia'),
('ssc_bgs',1,'wikipedia','Bengali language movement','https://en.wikipedia.org/wiki/Bengali_language_movement','en','wikipedia'),
('ssc_bgs',2,'wikipedia','Bangladesh Liberation War','https://en.wikipedia.org/wiki/Bangladesh_Liberation_War','en','wikipedia'),
('ssc_bgs',3,'wikipedia','Solar System','https://en.wikipedia.org/wiki/Solar_System','en','wikipedia'),
('ssc_bgs',4,'wikipedia','Geography of Bangladesh','https://en.wikipedia.org/wiki/Geography_of_Bangladesh','en','wikipedia'),
('ssc_bgs',5,'wikipedia','List of rivers of Bangladesh','https://en.wikipedia.org/wiki/List_of_rivers_of_Bangladesh','en','wikipedia'),
('ssc_bgs',6,'wikipedia','Citizenship','https://en.wikipedia.org/wiki/Citizenship','en','wikipedia'),
('ssc_bgs',7,'wikipedia','Government of Bangladesh','https://en.wikipedia.org/wiki/Government_of_Bangladesh','en','wikipedia'),
('ssc_bgs',8,'wikipedia','Elections in Bangladesh','https://en.wikipedia.org/wiki/Elections_in_Bangladesh','en','wikipedia'),
('ssc_bgs',9,'wikipedia','Bangladesh and the United Nations','https://en.wikipedia.org/wiki/Bangladesh_and_the_United_Nations','en','wikipedia'),
('ssc_bgs',10,'wikipedia','Economic system','https://en.wikipedia.org/wiki/Economic_system','en','wikipedia'),
('ssc_bgs',11,'wikipedia','Gross domestic product','https://en.wikipedia.org/wiki/Gross_domestic_product','en','wikipedia'),
('ssc_bgs',12,'wikipedia','Bangladesh Bank','https://en.wikipedia.org/wiki/Bangladesh_Bank','en','wikipedia'),
('ssc_bgs',13,'wikipedia','Socialization','https://en.wikipedia.org/wiki/Socialization','en','wikipedia'),
('ssc_bgs',14,'wikipedia','Social change','https://en.wikipedia.org/wiki/Social_change','en','wikipedia'),
('ssc_bgs',15,'wikipedia','Social issue','https://en.wikipedia.org/wiki/Social_issue','en','wikipedia'),
('ssc_physics',3,'phet','PhET: Forces and Motion: Basics','https://phet.colorado.edu/en/simulations/forces-and-motion-basics','en','http'),
('ssc_physics',4,'phet','PhET: Energy Skate Park: Basics','https://phet.colorado.edu/en/simulations/energy-skate-park-basics','en','http'),
('ssc_physics',5,'phet','PhET: Under Pressure','https://phet.colorado.edu/en/simulations/under-pressure','en','http'),
('ssc_physics',6,'phet','PhET: States of Matter: Basics','https://phet.colorado.edu/en/simulations/states-of-matter-basics','en','http'),
('ssc_physics',7,'phet','PhET: Waves Intro','https://phet.colorado.edu/en/simulations/waves-intro','en','http'),
('ssc_physics',9,'phet','PhET: Bending Light','https://phet.colorado.edu/en/simulations/bending-light','en','http'),
('ssc_physics',10,'phet','PhET: Balloons and Static Electricity','https://phet.colorado.edu/en/simulations/balloons-and-static-electricity','en','http'),
('ssc_physics',11,'phet','PhET: Circuit Construction Kit: DC','https://phet.colorado.edu/en/simulations/circuit-construction-kit-dc','en','http'),
('ssc_physics',12,'phet','PhET: Faraday''s Electromagnetic Lab','https://phet.colorado.edu/en/simulations/faradays-electromagnetic-lab','en','http'),
('ssc_physics',13,'phet','PhET: Alpha Decay','https://phet.colorado.edu/en/simulations/alpha-decay','en','http'),
('ssc_chemistry',2,'phet','PhET: States of Matter: Basics','https://phet.colorado.edu/en/simulations/states-of-matter-basics','en','http'),
('ssc_chemistry',3,'phet','PhET: Build an Atom','https://phet.colorado.edu/en/simulations/build-an-atom','en','http'),
('ssc_chemistry',5,'phet','PhET: Molecule Shapes','https://phet.colorado.edu/en/simulations/molecule-shapes','en','http'),
('ssc_chemistry',6,'phet','PhET: Reactants, Products and Leftovers','https://phet.colorado.edu/en/simulations/reactants-products-and-leftovers','en','http'),
('ssc_chemistry',7,'phet','PhET: Balancing Chemical Equations','https://phet.colorado.edu/en/simulations/balancing-chemical-equations','en','http'),
('ssc_chemistry',9,'phet','PhET: pH Scale','https://phet.colorado.edu/en/simulations/ph-scale','en','http'),
('ssc_biology',12,'phet','PhET: Natural Selection','https://phet.colorado.edu/en/simulations/natural-selection','en','http'),
('ssc_math',9,'phet','PhET: Trig Tour','https://phet.colorado.edu/en/simulations/trig-tour','en','http'),
('ssc_math',11,'phet','PhET: Proportion Playground','https://phet.colorado.edu/en/simulations/proportion-playground','en','http'),
('ssc_math',12,'phet','PhET: Graphing Lines','https://phet.colorado.edu/en/simulations/graphing-lines','en','http'),
('ssc_math',16,'phet','PhET: Area Builder','https://phet.colorado.edu/en/simulations/area-builder','en','http'),
('ssc_math',17,'phet','PhET: Center and Variability','https://phet.colorado.edu/en/simulations/center-and-variability','en','http'),
('ssc_higher_math',5,'phet','PhET: Graphing Quadratics','https://phet.colorado.edu/en/simulations/graphing-quadratics','en','http'),
('ssc_higher_math',8,'phet','PhET: Trig Tour','https://phet.colorado.edu/en/simulations/trig-tour','en','http'),
('ssc_higher_math',11,'phet','PhET: Graphing Lines','https://phet.colorado.edu/en/simulations/graphing-lines','en','http'),
('ssc_higher_math',12,'phet','PhET: Vector Addition','https://phet.colorado.edu/en/simulations/vector-addition','en','http'),
('ssc_higher_math',14,'phet','PhET: Plinko Probability','https://phet.colorado.edu/en/simulations/plinko-probability','en','http')
on conflict (subject_code, chapter_no, url) do nothing;

create table if not exists public.free_resources (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  category text not null check (category in ('research', 'reference', 'course', 'textbook', 'simulation')),
  name_bn text not null,
  name_en text not null,
  url text not null check (url ~ '^https://' and char_length(url) <= 300),
  description_bn text not null,
  description_en text not null,
  sort smallint not null default 100,
  check_mode text not null default 'http' check (check_mode in ('http', 'manual')),
  active boolean not null default true,
  fail_count smallint not null default 0 check (fail_count >= 0),
  last_status smallint,
  last_checked_at timestamptz
);
alter table public.free_resources enable row level security;
drop policy if exists "anyone reads active resources" on public.free_resources;
create policy "anyone reads active resources" on public.free_resources
  for select to anon, authenticated using (active);
revoke all on public.free_resources from anon, authenticated;
grant select on public.free_resources to anon, authenticated;
grant select, update on public.free_resources to service_role;

insert into public.free_resources (slug, category, name_bn, name_en, url, description_bn, description_en, sort, check_mode) values
  ('banglajol', 'research', 'বাংলাজল (BanglaJOL)', 'BanglaJOL', 'https://www.banglajol.info/',
   'বাংলাদেশের গবেষণা জার্নালের বিনামূল্যের সংগ্রহ।', 'Free archive of journals published in Bangladesh.', 10, 'http'),
  ('doaj', 'research', 'ডিওএজে (ওপেন অ্যাক্সেস জার্নাল)', 'DOAJ', 'https://doaj.org/',
   'বিশ্বের যাচাইকৃত ওপেন-অ্যাক্সেস জার্নালের তালিকা। অ্যাপের গবেষণা খোঁজ এখান থেকেই আসে।', 'Directory of vetted open-access journals; powers in-app article search.', 20, 'manual'),
  ('core', 'research', 'কোর (CORE)', 'CORE', 'https://core.ac.uk/',
   'বিশ্ববিদ্যালয়গুলোর বিনামূল্যের গবেষণাপত্রের পূর্ণ লেখা।', 'Full text of open research papers from universities worldwide.', 30, 'http'),
  ('arxiv', 'research', 'আরজাইভ (arXiv)', 'arXiv', 'https://arxiv.org/',
   'পদার্থ, গণিত ও কম্পিউটার বিজ্ঞানের প্রিপ্রিন্ট। প্রকাশের আগের লেখা, তাই সাবধানে পড়ুন।', 'Physics, maths and CS preprints (not yet peer-reviewed).', 40, 'http'),
  ('semantic-scholar', 'research', 'সেমান্টিক স্কলার', 'Semantic Scholar', 'https://www.semanticscholar.org/',
   'এআই-সহায়ক গবেষণাপত্র খোঁজ, সারাংশসহ।', 'AI-assisted paper search with TL;DR summaries.', 50, 'http'),
  ('openalex', 'research', 'ওপেনঅ্যালেক্স', 'OpenAlex', 'https://openalex.org/',
   'বিশ্বের গবেষণাপত্র, লেখক ও প্রতিষ্ঠানের উন্মুক্ত তালিকা।', 'Open catalogue of the world''s scholarly works.', 60, 'http'),
  ('google-scholar', 'research', 'গুগল স্কলার', 'Google Scholar', 'https://scholar.google.com/',
   'গবেষণাপত্র খোঁজার সবচেয়ে বড় সার্চ। "PDF" লেখা লিংকগুলো সাধারণত বিনামূল্যে।', 'Largest scholarly search; links marked [PDF] are usually free.', 70, 'manual'),
  ('europe-pmc', 'research', 'ইউরোপ পিএমসি', 'Europe PMC', 'https://europepmc.org/',
   'জীববিজ্ঞান ও চিকিৎসাবিজ্ঞানের বিনামূল্যের গবেষণা।', 'Free life-science and medical literature.', 80, 'manual'),
  ('banglapedia-bn', 'reference', 'বাংলাপিডিয়া', 'Banglapedia (Bangla)', 'https://bn.banglapedia.org/',
   'এশিয়াটিক সোসাইটির বাংলাদেশ বিষয়ক জাতীয় জ্ঞানকোষ।', 'National encyclopedia of Bangladesh (Asiatic Society).', 90, 'http'),
  ('banglapedia-en', 'reference', 'বাংলাপিডিয়া (ইংরেজি)', 'Banglapedia (English)', 'https://en.banglapedia.org/',
   'বাংলাপিডিয়ার ইংরেজি সংস্করণ।', 'English edition of Banglapedia.', 100, 'http'),
  ('wikipedia-bn', 'reference', 'বাংলা উইকিপিডিয়া', 'Bangla Wikipedia', 'https://bn.wikipedia.org/',
   'বাংলায় মুক্ত বিশ্বকোষ। তথ্য যাচাই করে ব্যবহার করুন।', 'Free encyclopedia in Bangla; verify facts.', 110, 'http'),
  ('nctb', 'textbook', 'এনসিটিবি পাঠ্যবই', 'NCTB textbooks', 'https://nctb.gov.bd/',
   'জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ডের অফিসিয়াল পাঠ্যবই।', 'Official national curriculum textbooks.', 120, 'manual'),
  ('muktopaath', 'course', 'মুক্তপাঠ', 'Muktopaath', 'https://muktopaath.gov.bd/',
   'সরকারের বিনামূল্যের বাংলা অনলাইন কোর্স।', 'Government free online courses in Bangla.', 130, 'http'),
  ('khan-academy', 'course', 'খান একাডেমি', 'Khan Academy', 'https://www.khanacademy.org/',
   'গণিত ও বিজ্ঞানের বিশ্বমানের বিনামূল্যের ভিডিও ও অনুশীলন।', 'World-class free maths and science practice.', 140, 'manual'),
  ('mit-ocw', 'course', 'এমআইটি ওপেনকোর্সওয়্যার', 'MIT OpenCourseWare', 'https://ocw.mit.edu/',
   'এমআইটির বিনামূল্যের বিশ্ববিদ্যালয় কোর্স (এইচএসসি/বিশ্ববিদ্যালয় স্তর)।', 'Free MIT university courses.', 150, 'http'),
  ('openstax', 'textbook', 'ওপেনস্ট্যাক্স', 'OpenStax', 'https://openstax.org/',
   'বিনামূল্যের পিয়ার-রিভিউড ইংরেজি পাঠ্যবই।', 'Free peer-reviewed English textbooks.', 160, 'manual'),
  ('phet', 'simulation', 'ফেট সিমুলেশন', 'PhET Simulations', 'https://phet.colorado.edu/',
   'পদার্থ, রসায়ন ও গণিতের ইন্টারঅ্যাক্টিভ সিমুলেশন; অনেকগুলো বাংলায়ও আছে।', 'Interactive science and maths simulations.', 170, 'http')
on conflict (slug) do nothing;

-- Mastery per chapter for the signed-in learner.
--   null = no published lessons yet, 0 = not started, 1 = some lessons done,
--   2 = all lessons done, 3 = + a passed chapter quiz,
--   4 = + every chapter quiz question at Leitner box >= 4 (long-term memory).
create or replace function public.my_chapter_mastery(p_year smallint)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  with uid as (select auth.uid() as id),
  ls as (
    select c.id as chapter_id, l.id as lesson_id
      from public.curriculum_chapters c
      join public.lessons l on l.chapter_id = c.id and l.status = 'published'
     where c.syllabus_year = p_year
  ),
  per as (
    select ls.chapter_id,
           count(*) as lessons,
           count(*) filter (where exists (
             select 1 from public.lesson_progress lp, uid
              where lp.lesson_id = ls.lesson_id and lp.user_id = uid.id and lp.completed_at is not null)) as done,
           bool_or(exists (
             select 1 from public.quizzes q join public.quiz_attempts qa on qa.quiz_id = q.id, uid
              where q.lesson_id = ls.lesson_id and qa.user_id = uid.id and qa.passed)) as passed
      from ls group by ls.chapter_id
  ),
  qq as (
    select ls.chapter_id, count(qn.id) as questions,
           count(rc.question_id) filter (where rc.box >= 4) as mastered
      from ls
      join public.quizzes q on q.lesson_id = ls.lesson_id
      join public.quiz_questions qn on qn.quiz_id = q.id
      left join public.review_cards rc on rc.question_id = qn.id and rc.user_id = (select id from uid)
     group by ls.chapter_id
  )
  select case when (select id from uid) is null then '[]'::jsonb else coalesce(jsonb_agg(jsonb_build_object(
           'chapter_id', per.chapter_id, 'lessons', per.lessons, 'done', per.done,
           'level', case
             when per.done = 0 then 0
             when per.done < per.lessons then 1
             when not coalesce(per.passed, false) then 2
             when coalesce(qq.questions, 0) > 0 and qq.mastered = qq.questions then 4
             else 3 end)), '[]'::jsonb) end
    from per left join qq on qq.chapter_id = per.chapter_id
$$;
revoke all on function public.my_chapter_mastery(smallint) from public, anon;
grant execute on function public.my_chapter_mastery(smallint) to authenticated;

-- ---------------------------------------------------------------------------
-- C. University admission preparation
-- ---------------------------------------------------------------------------
create table if not exists public.admission_exams (
  code text primary key check (code ~ '^[a-z0-9_]{2,40}$'),
  name_bn text not null,
  name_en text not null,
  session text not null,
  -- official = published circular for this session; last_cycle = previous
  -- session's rules shown until the new circular appears.
  fact_status text not null check (fact_status in ('official', 'last_cycle')),
  exam_date date,                -- Asia/Dhaka calendar date
  exam_time time,                -- local start time; null when not announced
  mcq_count smallint not null check (mcq_count between 0 and 200),
  mcq_minutes smallint not null check (mcq_minutes between 0 and 240),
  negative_mark numeric(4, 2) not null default 0 check (negative_mark between 0 and 1),
  has_written boolean not null default false,
  pass_rule_bn text not null,
  gpa_rule jsonb not null,
  merit_bn text not null,
  sections jsonb not null,
  source_urls text[] not null check (cardinality(source_urls) >= 1),
  verified_on date not null,
  sort smallint not null default 100
);
alter table public.admission_exams enable row level security;
drop policy if exists "anyone reads exams" on public.admission_exams;
create policy "anyone reads exams" on public.admission_exams for select to anon, authenticated using (true);
revoke all on public.admission_exams from anon, authenticated;
grant select on public.admission_exams to anon, authenticated;
grant select on public.admission_exams to service_role;

insert into public.admission_exams
  (code, name_bn, name_en, session, fact_status, exam_date, exam_time, mcq_count, mcq_minutes, negative_mark, has_written,
   pass_rule_bn, gpa_rule, merit_bn, sections, source_urls, verified_on, sort)
values
  ('du_science', 'ঢাকা বিশ্ববিদ্যালয় বিজ্ঞান ইউনিট', 'University of Dhaka, Science Unit', '2026-27', 'official',
   '2026-12-12', '11:00', 60, 45, 0.25, true,
   'এমসিকিউ ৬০-এ অন্তত ২৪ এবং লিখিত ৪০-এ অন্তত ১২ পেতে হবে। ভুল উত্তরে ০.২৫ কাটা।',
   '{"combined_min": 8.0, "each_min": 3.5, "note_bn": "এসএসসি ও এইচএসসি মিলিয়ে ন্যূনতম ৮.০, প্রতিটিতে ন্যূনতম ৩.৫।"}',
   'মোট ১২০: এমসিকিউ ৬০ + লিখিত ৪০ + জিপিএ ২০ (এসএসসি×২ + এইচএসসি×২)।',
   '[{"subject":"physics","count":15},{"subject":"chemistry","count":15},{"subject":"math","count":15},{"subject":"biology","count":15}]',
   array['https://www.prothomalo.com/education/admission/8dvu6debin', 'https://en.prothomalo.com/youth/education/yn8t4d7jwg', 'https://universityadmission.bd/du/'],
   '2026-11-29', 10),
  ('medical_mbbs', 'মেডিকেল (এমবিবিএস) ভর্তি পরীক্ষা', 'Medical (MBBS) Admission Test', '2026-27', 'official',
   '2026-12-18', null, 100, 75, 0.25, false,
   '১০০-তে অন্তত ৪০ পেলে উত্তীর্ণ। ভুল উত্তরে ০.২৫ কাটা।',
   '{"combined_min": 8.5, "each_min": 4.0, "note_bn": "এসএসসি ও এইচএসসি মিলিয়ে ন্যূনতম ৮.৫, প্রতিটিতে ন্যূনতম ৪.০ (সুবিধাবঞ্চিত উপজাতি ও পার্বত্য জেলার প্রার্থীদের জন্য মোট ৮.০, সঙ্গে জীববিজ্ঞানে নির্দিষ্ট ন্যূনতম গ্রেড পয়েন্ট; সার্কুলার দেখুন)।"}',
   'মোট ২০০: পরীক্ষা ১০০ + এসএসসি জিপিএ×৮ + এইচএসসি জিপিএ×১২।',
   '[{"subject":"biology","count":30},{"subject":"chemistry","count":25},{"subject":"physics","count":15},{"subject":"english","count":15},{"subject":"gk","count":15}]',
   array['https://en.prothomalo.com/youth/education/byvxx3687m', 'https://english.thedailycampus.com/university-admission/4003'],
   '2026-11-29', 20),
  ('gst_a', 'গুচ্ছ (জিএসটি) এ ইউনিট', 'GST Cluster, Unit A (Science)', '2025-26', 'last_cycle',
   null, null, 100, 60, 0.25, false,
   '১০০-তে অন্তত ৩০ পেলে উত্তীর্ণ (গত বছরের নিয়ম; নতুন সার্কুলার দেখুন)।',
   '{"combined_min": 7.0, "each_min": 3.25, "note_bn": "গত বছরের নিয়ম: মোট ন্যূনতম ৭.০০, প্রতিটিতে ৩.২৫। নতুন সার্কুলার মিলিয়ে নিন।"}',
   'পদার্থ ও রসায়ন বাধ্যতামূলক; গণিত/জীববিজ্ঞান থেকে অন্তত একটি, বাকিটির বদলে বাংলা বা ইংরেজি।',
   '[{"subject":"physics","count":25},{"subject":"chemistry","count":25},{"subject":"math","count":25},{"subject":"biology","count":25}]',
   array['https://admissioncircular.bd/gst-admission', 'https://students.bd/en/news/gst-cluster-a-unit-admission-test-marks-distribution-rules'],
   '2026-11-29', 30),
  ('buet', 'বুয়েট ভর্তি পরীক্ষা', 'BUET Admission Test', '2026-27', 'official',
   '2027-02-01', null, 0, 0, 0, true,
   'শুধু লিখিত পরীক্ষা। বিষয়ভিত্তিক জিপি শর্ত আছে, অফিসিয়াল সার্কুলার দেখুন।',
   '{"combined_min": null, "each_min": null, "note_bn": "বুয়েটে বিষয়ভিত্তিক জিপি শর্ত আছে; সার্কুলার দেখে যাচাই করুন।"}',
   'লিখিত পরীক্ষার নম্বরে মেধাতালিকা।',
   '[]',
   array['https://en.prothomalo.com/youth/education/fxxhkdlchm', 'https://english.thedailycampus.com/university-admission/940'],
   '2026-11-29', 40)
on conflict (code) do update set
  name_bn = excluded.name_bn, name_en = excluded.name_en, session = excluded.session,
  fact_status = excluded.fact_status, exam_date = excluded.exam_date, exam_time = excluded.exam_time, mcq_count = excluded.mcq_count,
  mcq_minutes = excluded.mcq_minutes, negative_mark = excluded.negative_mark, has_written = excluded.has_written,
  pass_rule_bn = excluded.pass_rule_bn, gpa_rule = excluded.gpa_rule, merit_bn = excluded.merit_bn,
  sections = excluded.sections, source_urls = excluded.source_urls, verified_on = excluded.verified_on, sort = excluded.sort;

create table if not exists public.admission_questions (
  id uuid primary key default gen_random_uuid(),
  seed_key text unique,
  subject text not null check (subject in ('physics', 'chemistry', 'biology', 'math', 'english', 'gk', 'bangla', 'ict')),
  prompt_bn text not null check (char_length(prompt_bn) between 3 and 600),
  prompt_en text check (prompt_en is null or char_length(prompt_en) <= 600),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  status text not null default 'published' check (status in ('published', 'retired')),
  origin text not null check (origin in ('seed', 'ai_draft_reviewed', 'teacher')),
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists admission_questions_subject_idx on public.admission_questions (subject) where status = 'published';
alter table public.admission_questions enable row level security;
revoke all on public.admission_questions from anon, authenticated;  -- read only through RPCs
grant select on public.admission_questions to service_role;   -- autopilot duplicate check

create table if not exists public.admission_question_keys (
  question_id uuid primary key references public.admission_questions(id) on delete cascade,
  correct_index smallint not null check (correct_index between 0 and 3),
  explanation_bn text not null check (char_length(explanation_bn) between 3 and 1000)
);
alter table public.admission_question_keys enable row level security;
revoke all on public.admission_question_keys from anon, authenticated;

create table if not exists public.admission_mock_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exam_code text not null references public.admission_exams(code) on delete cascade,
  question_ids uuid[] not null,
  seconds_allowed integer not null check (seconds_allowed > 0),
  started_at timestamptz not null default now(),
  deadline timestamptz not null,
  submitted_at timestamptz,
  correct smallint, wrong smallint, skipped smallint,
  score numeric(6, 2),
  late boolean,
  xp_awarded smallint not null default 0,
  breakdown jsonb
);
create index if not exists admission_mock_attempts_user_idx on public.admission_mock_attempts (user_id, started_at desc);
alter table public.admission_mock_attempts enable row level security;
drop policy if exists "users read own mocks" on public.admission_mock_attempts;
create policy "users read own mocks" on public.admission_mock_attempts
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.admission_mock_attempts from anon, authenticated;
grant select on public.admission_mock_attempts to authenticated;

alter table public.xp_events drop constraint if exists xp_events_source_type_check;
alter table public.xp_events add constraint xp_events_source_type_check check (source_type = any (array[
  'lesson_completed', 'quiz_passed', 'review_mastered', 'speaking_practice', 'admission_mock']));

-- Start (or resume) a timed mock. Questions are drawn server-side, weighted
-- by the exam's real subject distribution; keys never leave the server
-- until submission.
create or replace function public.start_admission_mock(p_exam_code text, p_size integer default 20)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := auth.uid();
  v_exam public.admission_exams%rowtype;
  v_open public.admission_mock_attempts%rowtype;
  v_size integer;
  v_pool integer;
  v_ids uuid[];
  v_extra uuid[];
  v_starts integer;
  v_spq numeric;
  v_secs integer;
  v_id uuid;
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '28000'; end if;
  select * into v_exam from public.admission_exams where code = p_exam_code;
  if not found or v_exam.mcq_count = 0 or jsonb_array_length(v_exam.sections) = 0 then
    raise exception 'exam has no MCQ section' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mock:' || v_uid::text, 0));

  -- Resume an unfinished, still-running attempt instead of creating another
  -- (protects learners on flaky rural connections).
  select * into v_open from public.admission_mock_attempts
   where user_id = v_uid and exam_code = p_exam_code and submitted_at is null and deadline > now()
   order by started_at desc limit 1;
  if found then
    v_id := v_open.id; v_ids := v_open.question_ids; v_secs := v_open.seconds_allowed;
  else
    select count(*) into v_starts from public.admission_mock_attempts
     where user_id = v_uid and (started_at at time zone 'Asia/Dhaka')::date = private.dhaka_today();
    if v_starts >= 20 then raise exception 'daily_mock_limit' using errcode = 'P0001'; end if;

    select count(*) into v_pool from public.admission_questions q
     where q.status = 'published'
       and q.subject in (select s->>'subject' from jsonb_array_elements(v_exam.sections) s);
    v_size := least(greatest(coalesce(p_size, 20), 5), v_exam.mcq_count, v_pool);
    if v_size < 5 then raise exception 'not_enough_questions' using errcode = 'P0001'; end if;

    -- Largest-remainder apportionment of v_size across sections.
    with secs as (
      select s->>'subject' as subj, (s->>'count')::numeric as cnt from jsonb_array_elements(v_exam.sections) s
    ), q0 as (
      select subj, v_size * cnt / sum(cnt) over () as exact from secs
    ), q1 as (
      select subj, floor(exact)::int as base, exact - floor(exact) as frac from q0
    ), quota as (
      select subj, base + case when row_number() over (order by frac desc, subj)
                                    <= v_size - sum(base) over () then 1 else 0 end as q
        from q1
    ), ranked as (
      select q.id, q.subject, row_number() over (partition by q.subject order by random()) as rn
        from public.admission_questions q where q.status = 'published'
    )
    select coalesce(array_agg(r.id), '{}') into v_ids
      from ranked r join quota on quota.subj = r.subject where r.rn <= quota.q;

    -- A thin section borrows from the others so the learner still gets v_size.
    if cardinality(v_ids) < v_size then
      select coalesce(array_agg(id), '{}') into v_extra from (
        select q.id from public.admission_questions q
         where q.status = 'published' and q.id <> all (v_ids)
           and q.subject in (select s->>'subject' from jsonb_array_elements(v_exam.sections) s)
         order by random() limit v_size - cardinality(v_ids)) x;
      v_ids := v_ids || v_extra;
    end if;
    select array_agg(x order by random()) into v_ids from unnest(v_ids) x;

    v_spq := (v_exam.mcq_minutes * 60)::numeric / v_exam.mcq_count;
    v_secs := ceil(cardinality(v_ids) * v_spq)::int;
    insert into public.admission_mock_attempts (user_id, exam_code, question_ids, seconds_allowed, deadline)
    values (v_uid, p_exam_code, v_ids, v_secs, now() + make_interval(secs => v_secs))
    returning id into v_id;
    select * into v_open from public.admission_mock_attempts where id = v_id;
  end if;

  return jsonb_build_object(
    'attempt_id', v_id,
    'exam_code', p_exam_code,
    'seconds_allowed', v_secs,
    'seconds_left', greatest(0, floor(extract(epoch from v_open.deadline - now())))::int,
    'negative_mark', v_exam.negative_mark,
    'questions', (select jsonb_agg(jsonb_build_object(
                     'id', q.id, 'subject', q.subject, 'prompt_bn', q.prompt_bn,
                     'prompt_en', q.prompt_en, 'options', q.options) order by u.ord)
                    from unnest(v_ids) with ordinality u(id, ord)
                    join public.admission_questions q on q.id = u.id));
end $$;
revoke all on function public.start_admission_mock(text, integer) from public, anon;
grant execute on function public.start_admission_mock(text, integer) to authenticated;

-- Grade a mock. Idempotent: a second call returns the stored result.
-- p_answers = {"<question uuid>": 0..3 | null}; anything else counts as skipped.
create or replace function public.submit_admission_mock(p_attempt_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := auth.uid();
  a public.admission_mock_attempts%rowtype;
  v_neg numeric;
  v_ans jsonb := case when jsonb_typeof(p_answers) = 'object' then p_answers else '{}'::jsonb end;
  v_correct int := 0; v_wrong int := 0; v_skipped int := 0;
  v_score numeric; v_pct numeric; v_late boolean; v_xp int := 0; v_awarded_today int;
  v_breakdown jsonb; v_review jsonb;
begin
  if v_uid is null then raise exception 'sign in required' using errcode = '28000'; end if;
  select * into a from public.admission_mock_attempts where id = p_attempt_id and user_id = v_uid for update;
  if not found then raise exception 'attempt not found' using errcode = 'P0002'; end if;
  select negative_mark into v_neg from public.admission_exams where code = a.exam_code;

  -- Per-question review (keys are revealed only for this attempt's questions).
  with g as (
    select u.ord, q.id, q.subject, k.correct_index, k.explanation_bn,
           case when (v_ans->>q.id::text) ~ '^[0-3]$' then (v_ans->>q.id::text)::int end as chosen
      from unnest(a.question_ids) with ordinality u(id, ord)
      join public.admission_questions q on q.id = u.id
      join public.admission_question_keys k on k.question_id = q.id
  )
  select count(*) filter (where chosen = correct_index),
         count(*) filter (where chosen is not null and chosen <> correct_index),
         count(*) filter (where chosen is null),
         jsonb_agg(jsonb_build_object('id', id, 'chosen', chosen, 'correct_index', correct_index,
                                      'explanation_bn', explanation_bn) order by ord)
    into v_correct, v_wrong, v_skipped, v_review from g;

  if a.submitted_at is not null then
    return jsonb_build_object('attempt_id', a.id, 'already_submitted', true, 'correct', a.correct,
      'wrong', a.wrong, 'skipped', a.skipped, 'score', a.score, 'max_score', cardinality(a.question_ids),
      'late', a.late, 'xp_awarded', a.xp_awarded, 'breakdown', a.breakdown,
      'review', v_review);
  end if;

  with g as (
    select q.subject,
           case when (v_ans->>q.id::text) ~ '^[0-3]$' then (v_ans->>q.id::text)::int end as chosen,
           k.correct_index
      from unnest(a.question_ids) u(id)
      join public.admission_questions q on q.id = u.id
      join public.admission_question_keys k on k.question_id = q.id
  )
  select jsonb_object_agg(subject, jsonb_build_object('correct', c, 'wrong', w, 'skipped', s)) into v_breakdown
    from (select subject, count(*) filter (where chosen = correct_index) c,
                 count(*) filter (where chosen is not null and chosen <> correct_index) w,
                 count(*) filter (where chosen is null) s
            from g group by subject) t;

  v_score := v_correct - v_wrong * v_neg;
  v_pct := 100.0 * v_score / greatest(cardinality(a.question_ids), 1);
  v_late := now() > a.deadline + interval '20 seconds';   -- grace for slow networks

  -- XP: on time, >= 10 questions, >= 40 %, at most 3 rewarded mocks per Dhaka day.
  if not v_late and cardinality(a.question_ids) >= 10 and v_pct >= 40 then
    select count(*) into v_awarded_today from public.xp_events
     where user_id = v_uid and source_type = 'admission_mock'
       and (created_at at time zone 'Asia/Dhaka')::date = private.dhaka_today();
    if v_awarded_today < 3 then
      v_xp := private.award_xp(v_uid, 'admission_mock', a.id, least(50, round(v_pct / 2))::int);
    end if;
  end if;

  update public.admission_mock_attempts set submitted_at = now(), correct = v_correct, wrong = v_wrong,
         skipped = v_skipped, score = v_score, late = v_late, xp_awarded = v_xp, breakdown = coalesce(v_breakdown, '{}')
   where id = a.id;

  return jsonb_build_object('attempt_id', a.id, 'already_submitted', false, 'correct', v_correct,
    'wrong', v_wrong, 'skipped', v_skipped, 'score', v_score, 'max_score', cardinality(a.question_ids),
    'late', v_late, 'xp_awarded', v_xp, 'breakdown', coalesce(v_breakdown, '{}'), 'review', v_review);
end $$;
revoke all on function public.submit_admission_mock(uuid, jsonb) from public, anon;
grant execute on function public.submit_admission_mock(uuid, jsonb) to authenticated;

create or replace function public.my_admission_stats()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  with mine as (
    select * from public.admission_mock_attempts
     where user_id = auth.uid() and submitted_at is not null
  ), sub as (
    select b.key as subject, sum((b.value->>'correct')::int) c, sum((b.value->>'wrong')::int) w,
           sum((b.value->>'skipped')::int) s
      from mine, jsonb_each(mine.breakdown) b group by b.key
  )
  select jsonb_build_object(
    'exams', coalesce((select jsonb_agg(jsonb_build_object('exam_code', exam_code, 'attempts', n,
               'best_pct', best, 'avg_pct', avg_pct, 'last_at', last_at))
             from (select exam_code, count(*) n,
                          round(max(100.0 * score / cardinality(question_ids)), 1) best,
                          round(avg(100.0 * score / cardinality(question_ids)), 1) avg_pct,
                          max(submitted_at) last_at
                     from mine group by exam_code) e), '[]'::jsonb),
    'subjects', coalesce((select jsonb_agg(jsonb_build_object('subject', subject, 'correct', c, 'wrong', w,
               'skipped', s, 'accuracy_pct', case when c + w > 0 then round(100.0 * c / (c + w), 1) end)
               order by subject) from sub), '[]'::jsonb))
$$;
revoke all on function public.my_admission_stats() from public, anon;
grant execute on function public.my_admission_stats() to authenticated;

-- 42 seed MCQs (7 per subject). Each answer was computed/checked by hand and
-- is re-checked by supabase/tests/curriculum_admission_autopilot.sql.
insert into public.admission_questions (seed_key, subject, prompt_bn, prompt_en, options, origin) values
('phy-01','physics','স্থির অবস্থা থেকে 2 m/s² সুষম ত্বরণে চলা একটি বস্তু 5 s-এ কত দূরত্ব অতিক্রম করবে?','A body starts from rest with a = 2 m/s². Distance covered in 5 s?','["10 m","25 m","50 m","5 m"]'::jsonb,'seed'),
('phy-02','physics','ক্ষমতার একক কোনটি?','Which is a unit of power?','["J/s","N/s","J","N·m"]'::jsonb,'seed'),
('phy-03','physics','প্রতিসরণাঙ্ক 1.5 এমন কাচে আলোর বেগ কত? (শূন্যে c = 3×10⁸ m/s)','Speed of light in glass of refractive index 1.5?','["4.5×10⁸ m/s","1.5×10⁸ m/s","3×10⁸ m/s","2×10⁸ m/s"]'::jsonb,'seed'),
('phy-04','physics','দুটি 6 Ω রোধ সমান্তরালে যুক্ত করলে তুল্যরোধ কত?','Equivalent resistance of two 6 Ω resistors in parallel?','["12 Ω","6 Ω","3 Ω","36 Ω"]'::jsonb,'seed'),
('phy-05','physics','2 kg ভরের একটি বস্তুকে 5 m উপরে তুললে বিভবশক্তি কত হবে? (g = 9.8 m/s²)','Potential energy gained by 2 kg raised 5 m (g = 9.8 m/s²)?','["196 J","98 J","49 J","10 J"]'::jsonb,'seed'),
('phy-06','physics','একটি তেজস্ক্রিয় পদার্থের অর্ধায়ু 10 দিন। 30 দিন পর মূল পদার্থের কত অংশ অবশিষ্ট থাকবে?','Half-life 10 days. Fraction remaining after 30 days?','["1/8","1/3","1/2","1/4"]'::jsonb,'seed'),
('phy-07','physics','50 Hz কম্পাঙ্ক ও 4 m তরঙ্গদৈর্ঘ্যের একটি তরঙ্গের বেগ কত?','Speed of a wave with f = 50 Hz and λ = 4 m?','["0.08 m/s","12.5 m/s","54 m/s","200 m/s"]'::jsonb,'seed'),
('chem-01','chemistry','36 g পানিতে (H₂O) কত মোল পানি আছে?','How many moles are in 36 g of water (H₂O)?','["0.5","1","2","3"]'::jsonb,'seed'),
('chem-02','chemistry','0.01 M HCl দ্রবণের pH কত?','pH of 0.01 M HCl?','["1","2","12","7"]'::jsonb,'seed'),
('chem-03','chemistry','সোডিয়ামের (Na, পারমাণবিক সংখ্যা 11) ইলেকট্রন বিন্যাস কোনটি?','Electron configuration of sodium (Z = 11)?','["1s² 2s² 2p⁶ 3s¹","1s² 2s² 2p⁶ 3s²","1s² 2s² 2p⁵ 3s²","1s² 2s² 2p⁶"]'::jsonb,'seed'),
('chem-04','chemistry','নিচের কোনটি নিষ্ক্রিয় (মহৎ) গ্যাস?','Which one is a noble gas?','["Cl₂ (ক্লোরিন)","N₂ (নাইট্রোজেন)","O₂ (অক্সিজেন)","Ar (আর্গন)"]'::jsonb,'seed'),
('chem-05','chemistry','NaCl-এ কোন ধরনের রাসায়নিক বন্ধন থাকে?','What type of bond is present in NaCl?','["হাইড্রোজেন বন্ধন","সমযোজী বন্ধন","আয়নিক বন্ধন","ধাতব বন্ধন"]'::jsonb,'seed'),
('chem-06','chemistry','অ্যাভোগেড্রো সংখ্যার মান কত?','Value of Avogadro''s number?','["9.8","6.022×10²³","3×10⁸","1.6×10⁻¹⁹"]'::jsonb,'seed'),
('chem-07','chemistry','KMnO₄ যৌগে Mn-এর জারণ সংখ্যা কত?','Oxidation number of Mn in KMnO₄?','["+7","+2","+4","+6"]'::jsonb,'seed'),
('bio-01','biology','কোষের শক্তিঘর বলা হয় কোনটিকে?','Which organelle is called the powerhouse of the cell?','["গলজি বস্তু","লাইসোসোম","রাইবোসোম","মাইটোকন্ড্রিয়া"]'::jsonb,'seed'),
('bio-02','biology','মানুষের দেহকোষে ক্রোমোসোম সংখ্যা কত?','Number of chromosomes in a human somatic cell?','["23","44","46","48"]'::jsonb,'seed'),
('bio-03','biology','সালোকসংশ্লেষণ কোষের কোন অঙ্গাণুতে ঘটে?','Where in the cell does photosynthesis take place?','["মাইটোকন্ড্রিয়া","ক্লোরোপ্লাস্ট","নিউক্লিয়াস","রাইবোসোম"]'::jsonb,'seed'),
('bio-04','biology','কোন রক্তগ্রুপকে সর্বজনীন দাতা বলা হয়?','Which blood group is called the universal donor?','["O","A","B","AB"]'::jsonb,'seed'),
('bio-05','biology','ইনসুলিন কোথা থেকে নিঃসৃত হয়?','Which organ secretes insulin?','["পাকস্থলী","বৃক্ক","যকৃৎ","অগ্ন্যাশয়"]'::jsonb,'seed'),
('bio-06','biology','মিয়োসিস কোষ বিভাজনের ফলে কী উৎপন্ন হয়?','What does meiosis produce?','["চারটি ডিপ্লয়েড কোষ","দুটি ডিপ্লয়েড কোষ","চারটি হ্যাপ্লয়েড কোষ","দুটি হ্যাপ্লয়েড কোষ"]'::jsonb,'seed'),
('bio-07','biology','বৃক্কের গঠনগত ও কার্যগত একক কোনটি?','Structural and functional unit of the kidney?','["নিউরন","নেফ্রন","অ্যালভিওলাস","ভিলাস"]'::jsonb,'seed'),
('math-01','math','log₂32 এর মান কত?','Value of log₂32?','["5","6","16","4"]'::jsonb,'seed'),
('math-02','math','x² − 5x + 6 = 0 সমীকরণের মূলদ্বয়ের যোগফল কত?','Sum of the roots of x² − 5x + 6 = 0?','["6","−6","−5","5"]'::jsonb,'seed'),
('math-03','math','মূলবিন্দু (0, 0) থেকে (3, 4) বিন্দুর দূরত্ব কত?','Distance from (0, 0) to (3, 4)?','["25","1","5","7"]'::jsonb,'seed'),
('math-04','math','sin 30° এর মান কত?','Value of sin 30°?','["1/√2","1/2","√3/2","1"]'::jsonb,'seed'),
('math-05','math','(1 + x)⁴ এর বিস্তৃতিতে x² এর সহগ কত?','Coefficient of x² in the expansion of (1 + x)⁴?','["6","8","12","4"]'::jsonb,'seed'),
('math-06','math','দুটি নিরপেক্ষ ছক্কা একসাথে নিক্ষেপ করলে যোগফল 7 হওয়ার সম্ভাবনা কত?','Probability that two fair dice sum to 7?','["1/12","7/36","1/9","1/6"]'::jsonb,'seed'),
('math-07','math','(1, 2) ও (3, 8) বিন্দুগামী সরলরেখার ঢাল কত?','Slope of the line through (1, 2) and (3, 8)?','["1/3","2","3","6"]'::jsonb,'seed'),
('eng-01','english','Choose the synonym of "abundant".','Choose the synonym of "abundant".','["scarce","plentiful","tiny","rare"]'::jsonb,'seed'),
('eng-02','english','Choose the antonym of "ancient".','Choose the antonym of "ancient".','["modern","antique","historic","old"]'::jsonb,'seed'),
('eng-03','english','He has been living here ___ 2015.','He has been living here ___ 2015.','["from","at","for","since"]'::jsonb,'seed'),
('eng-04','english','Neither the teacher nor the students ___ present.','Neither the teacher nor the students ___ present.','["has been","was","were","is"]'::jsonb,'seed'),
('eng-05','english','Choose the correct passive form: "She writes a letter."','Choose the correct passive form: "She writes a letter."','["A letter was written by her.","A letter is written by her.","A letter has been written by her.","A letter is being written by her."]'::jsonb,'seed'),
('eng-06','english','Which spelling is correct?','Which spelling is correct?','["Accommodation","Acomodation","Accomodation","Acommodation"]'::jsonb,'seed'),
('eng-07','english','The phrase "look after" means:','The phrase "look after" means:','["look at","admire","search for","take care of"]'::jsonb,'seed'),
('gk-01','gk','শহীদ দিবস ও আন্তর্জাতিক মাতৃভাষা দিবস কোন দিন?','When is Language Martyrs'' Day / International Mother Language Day?','["১৬ ডিসেম্বর","১৪ এপ্রিল","২১ ফেব্রুয়ারি","২৬ মার্চ"]'::jsonb,'seed'),
('gk-02','gk','বাংলাদেশের স্বাধীনতা দিবস কোন দিন?','Independence Day of Bangladesh?','["১৬ ডিসেম্বর","২৬ মার্চ","২১ ফেব্রুয়ারি","১৭ মার্চ"]'::jsonb,'seed'),
('gk-03','gk','বাংলাদেশের বিজয় দিবস কোন দিন?','Victory Day of Bangladesh?','["১৬ ডিসেম্বর","৭ মার্চ","২৬ মার্চ","১৫ আগস্ট"]'::jsonb,'seed'),
('gk-04','gk','বিশ্বের বৃহত্তম ম্যানগ্রোভ বন কোনটি?','The world''s largest mangrove forest?','["লাউয়াছড়া","ভাওয়াল","আমাজন","সুন্দরবন"]'::jsonb,'seed'),
('gk-05','gk','বাংলাদেশের মুদ্রার নাম কী?','What is the currency of Bangladesh?','["পাউন্ড","রুপি","টাকা","দিনার"]'::jsonb,'seed'),
('gk-06','gk','বাংলাদেশ কত সালে জাতিসংঘের সদস্যপদ লাভ করে?','In which year did Bangladesh join the United Nations?','["১৯৭২","১৯৭৪","১৯৭৫","১৯৭১"]'::jsonb,'seed'),
('gk-07','gk','পদ্মা সেতু কত সালে যান চলাচলের জন্য উদ্বোধন করা হয়?','In which year was the Padma Bridge opened to traffic?','["২০২২","২০২৩","২০২০","২০২১"]'::jsonb,'seed')
on conflict (seed_key) do nothing;

insert into public.admission_question_keys (question_id, correct_index, explanation_bn)
select q.id, v.ci, v.ex
  from (values
('phy-01',1,'s = ut + ½at² = 0 + ½ × 2 × 5² = 25 m।'),
('phy-02',0,'ক্ষমতা = কাজ ÷ সময়, তাই একক J/s বা ওয়াট (W)। N·m হলো কাজ বা শক্তির একক।'),
('phy-03',3,'v = c ÷ n = 3×10⁸ ÷ 1.5 = 2×10⁸ m/s।'),
('phy-04',2,'1/R = 1/6 + 1/6 = 1/3, তাই R = 3 Ω।'),
('phy-05',1,'Ep = mgh = 2 × 9.8 × 5 = 98 J।'),
('phy-06',0,'30 দিন = 3টি অর্ধায়ু, তাই অবশিষ্ট (1/2)³ = 1/8।'),
('phy-07',3,'v = fλ = 50 × 4 = 200 m/s।'),
('chem-01',2,'H₂O-এর মোলার ভর = 2×1 + 16 = 18 g/mol; 36 ÷ 18 = 2 মোল।'),
('chem-02',1,'HCl তীব্র এসিড, সম্পূর্ণ বিয়োজিত হয়: [H⁺] = 10⁻² M, pH = −log(10⁻²) = 2।'),
('chem-03',0,'11টি ইলেকট্রন: 2 + 2 + 6 + 1, তাই 1s² 2s² 2p⁶ 3s¹।'),
('chem-04',3,'আর্গন পর্যায় সারণির গ্রুপ 18-এর মৌল, তাই নিষ্ক্রিয় গ্যাস।'),
('chem-05',2,'Na একটি ইলেকট্রন দিয়ে Na⁺ এবং Cl তা নিয়ে Cl⁻ হয়; বিপরীত আধানের আকর্ষণই আয়নিক বন্ধন।'),
('chem-06',1,'1 মোল পদার্থে 6.022×10²³টি কণা থাকে। 3×10⁸ আলোর বেগ, 1.6×10⁻¹⁹ ইলেকট্রনের আধান।'),
('chem-07',0,'(+1) + x + 4(−2) = 0, তাই x = +7।'),
('bio-01',3,'মাইটোকন্ড্রিয়ায় কোষীয় শ্বসনের মাধ্যমে ATP তৈরি হয়, তাই একে শক্তিঘর বলে।'),
('bio-02',2,'দেহকোষে 23 জোড়া অর্থাৎ 46টি ক্রোমোসোম থাকে; জননকোষে থাকে 23টি।'),
('bio-03',1,'ক্লোরোপ্লাস্টে থাকা ক্লোরোফিল আলোকশক্তি শোষণ করে খাদ্য তৈরি করে।'),
('bio-04',0,'O গ্রুপের লোহিত কণিকায় A বা B অ্যান্টিজেন থাকে না, তাই এটি সর্বজনীন দাতা (বিশেষত O নেগেটিভ)। AB হলো সর্বজনীন গ্রহীতা।'),
('bio-05',3,'অগ্ন্যাশয়ের আইলেটস অব ল্যাঙ্গারহ্যান্সের বিটা কোষ ইনসুলিন নিঃসরণ করে রক্তে গ্লুকোজ নিয়ন্ত্রণ করে।'),
('bio-06',2,'মিয়োসিসে একটি ডিপ্লয়েড কোষ দুবার বিভাজিত হয়ে ক্রোমোসোম সংখ্যা অর্ধেক এমন চারটি হ্যাপ্লয়েড কোষ তৈরি করে।'),
('bio-07',1,'নেফ্রন রক্ত ছেঁকে মূত্র তৈরি করে। নিউরন স্নায়ুতন্ত্রের, অ্যালভিওলাস ফুসফুসের একক।'),
('math-01',0,'2⁵ = 32, তাই log₂32 = 5।'),
('math-02',3,'মূলদ্বয় 2 ও 3, যোগফল 5 (সূত্র: −b/a = 5)।'),
('math-03',2,'দূরত্ব = √(3² + 4²) = √25 = 5।'),
('math-04',1,'sin 30° = 1/2; √3/2 হলো sin 60°, 1/√2 হলো sin 45°।'),
('math-05',0,'সহগ = ⁴C₂ = 4!/(2!·2!) = 6।'),
('math-06',3,'অনুকূল ফল (1,6),(2,5),(3,4),(4,3),(5,2),(6,1) = 6টি; মোট 36টি; 6/36 = 1/6।'),
('math-07',2,'ঢাল = (8 − 2) ÷ (3 − 1) = 6 ÷ 2 = 3।'),
('eng-01',1,'abundant মানে প্রচুর, তাই সমার্থক plentiful। scarce ও rare বিপরীত অর্থ।'),
('eng-02',0,'ancient মানে প্রাচীন, বিপরীত শব্দ modern (আধুনিক)।'),
('eng-03',3,'নির্দিষ্ট সময়বিন্দু (2015) থেকে শুরু বোঝাতে perfect continuous tense-এ since বসে; সময়ের পরিমাণ (যেমন 5 years) হলে for।'),
('eng-04',2,'neither ... nor-এ verb কাছের subject অনুযায়ী হয়; কাছের subject students (plural), তাই were।'),
('eng-05',1,'Present indefinite-এর passive: object + am/is/are + past participle + by + agent, তাই A letter is written by her.'),
('eng-06',0,'সঠিক বানানে দুটি c এবং দুটি m থাকে: Accommodation।'),
('eng-07',3,'look after মানে দেখাশোনা করা বা যত্ন নেওয়া (take care of)। খোঁজা হলো look for।'),
('gk-01',2,'১৯৫২ সালের ২১ ফেব্রুয়ারি ভাষা আন্দোলনের শহীদদের স্মরণে এ দিবস; ইউনেস্কো ১৯৯৯ সালে একে আন্তর্জাতিক মাতৃভাষা দিবস ঘোষণা করে।'),
('gk-02',1,'১৯৭১ সালের ২৬ মার্চ স্বাধীনতা ঘোষণা করা হয়; ১৬ ডিসেম্বর বিজয় দিবস।'),
('gk-03',0,'১৯৭১ সালের ১৬ ডিসেম্বর পাকিস্তানি বাহিনী আত্মসমর্পণ করে, তাই এটি বিজয় দিবস।'),
('gk-04',3,'বাংলাদেশ ও ভারতজুড়ে বিস্তৃত সুন্দরবন বিশ্বের বৃহত্তম একক ম্যানগ্রোভ বন এবং ইউনেস্কো বিশ্ব ঐতিহ্য।'),
('gk-05',2,'বাংলাদেশের মুদ্রা টাকা (BDT), যা বাংলাদেশ ব্যাংক নিয়ন্ত্রণ করে।'),
('gk-06',1,'১৯৭৪ সালের ১৭ সেপ্টেম্বর বাংলাদেশ জাতিসংঘের ১৩৬তম সদস্য হয়।'),
('gk-07',0,'পদ্মা সেতু ২০২২ সালের ২৫ জুন উদ্বোধন করা হয়।')
  ) as v(seed_key, ci, ex)
  join public.admission_questions q on q.seed_key = v.seed_key
on conflict (question_id) do nothing;

-- ---------------------------------------------------------------------------
-- D. Teacher review queue. AI output is NEVER shown to students until a
--    teacher/admin approves it.
-- ---------------------------------------------------------------------------
create table if not exists public.content_drafts (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'admission_mcq' check (kind in ('admission_mcq')),
  subject text not null check (subject in ('physics', 'chemistry', 'biology', 'math', 'english', 'gk', 'bangla', 'ict')),
  payload jsonb not null,
  status text not null default 'pending_review' check (status in ('pending_review', 'approved', 'rejected')),
  generator_model text,
  verifier_model text,
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) <= 500),
  published_question_id uuid references public.admission_questions(id) on delete set null
);
create index if not exists content_drafts_status_idx on public.content_drafts (status, created_at);
alter table public.content_drafts enable row level security;
revoke all on public.content_drafts from anon, authenticated;
grant select, insert on public.content_drafts to service_role;

-- Shared validator: returns null when OK, otherwise a short reason.
create or replace function private.mcq_payload_problem(p jsonb)
returns text
language plpgsql
immutable
set search_path to ''
as $$
declare v_opt jsonb; v_seen text[] := '{}'; v_t text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return 'payload must be an object'; end if;
  if coalesce(jsonb_typeof(p->'prompt_bn'), '') <> 'string' or char_length(btrim(p->>'prompt_bn')) not between 5 and 600 then return 'prompt_bn'; end if;
  if p ? 'prompt_en' and jsonb_typeof(p->'prompt_en') not in ('string', 'null') then return 'prompt_en'; end if;
  if char_length(coalesce(p->>'prompt_en', '')) > 600 then return 'prompt_en'; end if;
  if coalesce(jsonb_typeof(p->'options'), '') <> 'array' or jsonb_array_length(p->'options') <> 4 then return 'options must be 4'; end if;
  for v_opt in select * from jsonb_array_elements(p->'options') loop
    if jsonb_typeof(v_opt) <> 'string' then return 'option type'; end if;
    v_t := lower(btrim(v_opt #>> '{}'));
    if char_length(v_t) not between 1 and 200 then return 'option length'; end if;
    if v_t = any (v_seen) then return 'duplicate option'; end if;
    v_seen := v_seen || v_t;
  end loop;
  if coalesce(jsonb_typeof(p->'correct_index'), '') <> 'number' or (p->>'correct_index') !~ '^[0-3]$' then return 'correct_index'; end if;
  if coalesce(jsonb_typeof(p->'explanation_bn'), '') <> 'string' or char_length(btrim(p->>'explanation_bn')) not between 5 and 1000 then return 'explanation_bn'; end if;
  return null;
end $$;

create or replace function public.list_content_drafts(p_status text default 'pending_review', p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
begin
  if not (private.has_role('teacher') or private.has_role('admin')) then
    raise exception 'reviewer role required' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at)
    from (select id, kind, subject, payload, status, generator_model, verifier_model, created_at, review_note
            from public.content_drafts where status = p_status
           order by created_at limit least(greatest(coalesce(p_limit, 50), 1), 200)) d), '[]'::jsonb);
end $$;
revoke all on function public.list_content_drafts(text, integer) from public, anon;
grant execute on function public.list_content_drafts(text, integer) to authenticated;

-- Approve (optionally with a corrected payload) or reject a draft.
create or replace function public.review_content_draft(p_id uuid, p_approve boolean, p_note text default null, p_payload jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare d public.content_drafts%rowtype; v_payload jsonb; v_problem text; v_qid uuid;
begin
  if not (private.has_role('teacher') or private.has_role('admin')) then
    raise exception 'reviewer role required' using errcode = '42501';
  end if;
  select * into d from public.content_drafts where id = p_id for update;
  if not found then raise exception 'draft not found' using errcode = 'P0002'; end if;
  if d.status <> 'pending_review' then raise exception 'draft already reviewed' using errcode = 'P0001'; end if;
  if not p_approve then
    update public.content_drafts set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(),
           review_note = left(p_note, 500) where id = p_id;
    return jsonb_build_object('id', p_id, 'status', 'rejected');
  end if;
  v_payload := coalesce(p_payload, d.payload);
  v_problem := private.mcq_payload_problem(v_payload);
  if v_problem is not null then raise exception 'invalid payload: %', v_problem using errcode = '22023'; end if;
  insert into public.admission_questions (subject, prompt_bn, prompt_en, options, origin, reviewed_by)
  values (d.subject, btrim(v_payload->>'prompt_bn'), nullif(btrim(coalesce(v_payload->>'prompt_en', '')), ''),
          (select jsonb_agg(btrim(o #>> '{}')) from jsonb_array_elements(v_payload->'options') o),
          'ai_draft_reviewed', auth.uid())
  returning id into v_qid;
  insert into public.admission_question_keys (question_id, correct_index, explanation_bn)
  values (v_qid, (v_payload->>'correct_index')::smallint, btrim(v_payload->>'explanation_bn'));
  update public.content_drafts set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(),
         review_note = left(p_note, 500), payload = v_payload, published_question_id = v_qid where id = p_id;
  return jsonb_build_object('id', p_id, 'status', 'approved', 'question_id', v_qid);
end $$;
revoke all on function public.review_content_draft(uuid, boolean, text, jsonb) from public, anon;
grant execute on function public.review_content_draft(uuid, boolean, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- E. Autopilot plumbing
-- ---------------------------------------------------------------------------
-- Runtime config written by the autopilot (e.g. the currently best Gemini
-- model). Server-only: edge functions read it with the service role.
create table if not exists public.app_runtime_config (
  key text primary key check (key ~ '^[a-z0-9_.]{3,64}$'),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text not null default 'autopilot'
);
alter table public.app_runtime_config enable row level security;
revoke all on public.app_runtime_config from anon, authenticated;
grant select, insert, update on public.app_runtime_config to service_role;

create table if not exists public.autopilot_runs (
  id bigint generated always as identity primary key,
  task text not null check (task in ('models', 'links', 'content')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'partial', 'failed')),
  detail jsonb not null default '{}'
);
create index if not exists autopilot_runs_task_idx on public.autopilot_runs (task, started_at desc);
alter table public.autopilot_runs enable row level security;
revoke all on public.autopilot_runs from anon, authenticated;
grant select, insert, update, delete on public.autopilot_runs to service_role;
grant usage on sequence public.autopilot_runs_id_seq to service_role;

-- Shared secret between pg_cron (caller) and the autopilot edge function.
-- Generated in-database, so it never appears in git or CI logs.
create table if not exists private.autopilot_config (
  id smallint primary key default 1 check (id = 1),
  secret text not null,
  base_url text not null check (base_url ~ '^https://')
);
insert into private.autopilot_config (id, secret, base_url)
values (1, encode(extensions.gen_random_bytes(32), 'hex'), 'https://ruamhcchaeogodsltskw.supabase.co')
on conflict (id) do nothing;
revoke all on private.autopilot_config from public, anon, authenticated;

create or replace function public.autopilot_verify_key(p_key text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce(
    (select extensions.digest(secret, 'sha256') = extensions.digest(coalesce(p_key, ''), 'sha256')
       from private.autopilot_config where id = 1), false)
$$;
revoke all on function public.autopilot_verify_key(text) from public, anon, authenticated;
grant execute on function public.autopilot_verify_key(text) to service_role;

-- Research refunds: also give back the per-user daily research budget when
-- the failure was ours (provider error, crash). Safety blocks keep it spent,
-- otherwise a user could probe the filter for free.
drop function if exists public.finish_research(uuid, boolean, text, jsonb);
drop function if exists private.refund_research(uuid);

create or replace function private.refund_research(p_request_id uuid, p_refund_budget boolean default false)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare r public.research_requests%rowtype; v_day date;
begin
  update public.research_requests set status = 'failed', finished_at = now()
   where id = p_request_id and status = 'pending' returning * into r;
  if not found then return; end if;
  insert into public.token_ledger (user_id, delta, reason, ref_id)
  values (r.user_id, r.cost, 'refund_research', r.id)
  on conflict (user_id, reason, ref_id) do nothing;
  if p_refund_budget then
    v_day := (r.created_at at time zone 'Asia/Dhaka')::date;
    update public.ai_usage_buckets set request_count = request_count - 1
     where user_id = r.user_id and usage_date = v_day and bucket = 'research' and request_count > 0;
    update public.ai_usage_global set request_count = request_count - 1
     where usage_date = v_day and bucket = 'research' and request_count > 0;
  end if;
end $$;
revoke all on function private.refund_research(uuid, boolean) from public, anon, authenticated;

create or replace function public.finish_research(p_request_id uuid, p_ok boolean, p_answer text, p_sources jsonb,
                                                  p_refund_budget boolean default false)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if p_ok then
    update public.research_requests
       set status = 'done', answer = left(p_answer, 12000),
           sources = case when jsonb_typeof(p_sources) = 'array' then p_sources else '[]'::jsonb end,
           finished_at = now()
     where id = p_request_id and status = 'pending';
  else
    perform private.refund_research(p_request_id, coalesce(p_refund_budget, false));
  end if;
end $$;
revoke all on function public.finish_research(uuid, boolean, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.finish_research(uuid, boolean, text, jsonb, boolean) to service_role;

-- Safety net for crashed edge functions across ALL users (begin_research only
-- sweeps the caller's own stale rows).
create or replace function private.refund_stale_research()
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare v_id uuid; n integer := 0;
begin
  for v_id in select id from public.research_requests
               where status = 'pending' and created_at < now() - interval '10 minutes'
               order by created_at limit 500
  loop
    perform private.refund_research(v_id, true);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function private.refund_stale_research() from public, anon, authenticated;

-- Public, non-sensitive health summary for the app footer and GitHub watch.
create or replace function public.system_health()
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  -- max_gap = schedule interval + slack: models/links run daily, content
  -- only Mon/Thu (longest gap Thu -> Mon = 96 h).
  with t(task, max_gap) as (values ('models', interval '50 hours'), ('links', interval '50 hours'), ('content', interval '110 hours')),
  last_run as (
    select t.task, t.max_gap, r.status, r.finished_at, r.started_at,
           (select max(finished_at) from public.autopilot_runs o
             where o.task = t.task and o.status in ('ok', 'partial')) as last_ok
      from t left join lateral (
        select * from public.autopilot_runs r where r.task = t.task order by started_at desc limit 1) r on true
  ),
  graded as (
    select task, status, last_ok, started_at, max_gap,
           case
             when status is null then 'pending_first_run'
             when last_ok is null or last_ok < now() - max_gap then 'degraded'
             when status = 'failed' then 'degraded'
             -- the edge function's wall clock is 150 s; a run still "running"
             -- after an hour was killed mid-flight
             when status = 'running' and started_at < now() - interval '1 hour' then 'degraded'
             else 'ok' end as health
      from last_run
  )
  select jsonb_build_object(
    'checked_at', now(),
    'status', case
       when exists (select 1 from graded where health = 'degraded') then 'degraded'
       when exists (select 1 from public.research_requests
                     where status = 'pending' and created_at < now() - interval '30 minutes') then 'degraded'
       when not exists (select 1 from graded where health = 'ok') then 'pending_first_run'
       else 'ok' end,
    'tasks', (select jsonb_object_agg(task, jsonb_build_object('health', health, 'last_status', status, 'last_ok', last_ok)) from graded),
    'links', jsonb_build_object(
       'active', (select count(*) from public.chapter_global_links where active),
       'inactive', (select count(*) from public.chapter_global_links where not active)),
    'drafts_pending', (select count(*) from public.content_drafts where status = 'pending_review'),
    'question_bank', (select count(*) from public.admission_questions where status = 'published'),
    'stale_research', (select count(*) from public.research_requests
                        where status = 'pending' and created_at < now() - interval '30 minutes'),
    'models', jsonb_build_object(
       'chat', (select value->>'model' from public.app_runtime_config where key = 'ai.model.chat'),
       'research', (select value->>'model' from public.app_runtime_config where key = 'ai.model.research')))
$$;
revoke all on function public.system_health() from public;
grant execute on function public.system_health() to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- F. Schedules (pg_cron) + outbound HTTP (pg_net)
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create or replace function private.autopilot_invoke(p_task text)
returns bigint
language plpgsql
security definer
set search_path to ''
as $$
declare c private.autopilot_config%rowtype;
begin
  if p_task not in ('models', 'links', 'content') then raise exception 'unknown task'; end if;
  select * into c from private.autopilot_config where id = 1;
  return net.http_post(
    url := c.base_url || '/functions/v1/autopilot',
    body := jsonb_build_object('task', p_task),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-autopilot-key', c.secret),
    timeout_milliseconds := 140000);
end $$;
revoke all on function private.autopilot_invoke(text) from public, anon, authenticated;

-- Times are UTC. 21:00 UTC = 03:00 Asia/Dhaka (lowest traffic).
select cron.schedule('dibasala-refund-stale-research', '*/10 * * * *', $c$select private.refund_stale_research()$c$);
select cron.schedule('dibasala-autopilot-models', '0 21 * * *', $c$select private.autopilot_invoke('models')$c$);
select cron.schedule('dibasala-autopilot-links', '20 21 * * *', $c$select private.autopilot_invoke('links')$c$);
select cron.schedule('dibasala-autopilot-content', '40 21 * * 1,4', $c$select private.autopilot_invoke('content')$c$);
select cron.schedule('dibasala-housekeeping', '0 22 * * 0', $c$
  delete from cron.job_run_details where end_time < now() - interval '14 days';
  delete from public.autopilot_runs where started_at < now() - interval '90 days';
$c$);
