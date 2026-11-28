# শিক্ষক (Teacher) রোল দেওয়া — ধাপে ধাপে

AI-এর বানানো খসড়া প্রশ্ন শিক্ষার্থীরা দেখে **শুধু একজন শিক্ষক অনুমোদন দিলে**। রিভিউ কিউ খুলতে অ্যাকাউন্টের `role` হতে হবে `teacher` বা `admin`।
কেউ নিজের রোল নিজে বদলাতে পারে না: `profiles.role` কলামে `authenticated` ইউজারের UPDATE অনুমতি নেই, তাই রোল দিতে পারে শুধু প্রজেক্টের মালিক (Dashboard বা SQL)।

> রোল প্রতিটি অনুরোধে ডেটাবেস থেকে নতুন করে পড়া হয় (`private.has_role()`), JWT থেকে নয়। তাই রোল দেওয়ার পর **আবার সাইন ইন করতে হয় না**। শিক্ষক শুধু অ্যাপটি একবার রিফ্রেশ করলেই প্রোফাইলে "রিভিউ কিউ" দেখবেন।

## পদ্ধতি ১ — Supabase Dashboard (কোড ছাড়া)

1. শিক্ষক প্রথমে অ্যাপে (https://dibasala.vercel.app) সাধারণভাবে একটি অ্যাকাউন্ট খুলবেন এবং ইমেইল যাচাই করবেন।
2. https://supabase.com/dashboard → প্রজেক্ট **ruamhcchaeogodsltskw** খুলুন।
3. বাম মেনু → **Authentication → Users** → শিক্ষকের ইমেইল খুঁজুন → সারির **UID** কপি করুন।
4. বাম মেনু → **Table Editor → `profiles`** টেবিল।
5. ফিল্টার: `user_id` **equals** কপি করা UID।
6. `role` ঘরে ডাবল-ক্লিক করুন → `teacher` লিখুন (পুরো অ্যাডমিন হলে `admin`) → **Save**।
   - শুধু তিনটি মান গ্রহণযোগ্য: `learner`, `teacher`, `admin` (ডেটাবেস CHECK constraint)। ভুল বানান লিখলে সেভ হবে না।
7. শিক্ষককে বলুন অ্যাপ রিফ্রেশ করতে → নিচের ট্যাব **প্রোফাইল → রিভিউ কিউ**।

## পদ্ধতি ২ — SQL Editor (এক লাইনে)

Dashboard → **SQL Editor** → নতুন query → ইমেইল বদলে Run:

```sql
-- রোল দেওয়া (profile সারি না থাকলেও কাজ করে)
insert into public.profiles (user_id, role)
select id, 'teacher' from auth.users where lower(email) = lower('teacher@example.com')
on conflict (user_id) do update set role = excluded.role, updated_at = now()
returning user_id, role;
```

`returning` এ কোনো সারি না এলে ইমেইলটি এখনো সাইন-আপ করেনি।

রোল ফিরিয়ে নেওয়া:

```sql
update public.profiles set role = 'learner', updated_at = now()
where user_id = (select id from auth.users where lower(email) = lower('teacher@example.com'));
```

এখন কারা শিক্ষক/অ্যাডমিন:

```sql
select u.email, p.role, p.updated_at
from public.profiles p join auth.users u on u.id = p.user_id
where p.role in ('teacher', 'admin') order by p.role, u.email;
```

## রিভিউ কিউ কীভাবে কাজ করে

| কাজ | কীভাবে |
|---|---|
| অনুমোদন | **অনুমোদন** বোতামে এক ট্যাপ। প্রশ্নটি সঙ্গে সঙ্গে প্রকাশিত প্রশ্নব্যাংকে যায়। |
| বাতিল | **বাতিল** → কারণ বেছে নিন (ভুল উত্তর / অস্পষ্ট / সিলেবাসের বাইরে / ডুপ্লিকেট); চাইলে এক লাইন মন্তব্য। |
| ভুল ট্যাপ | প্রতিটি সিদ্ধান্ত ৫ সেকেন্ড অপেক্ষা করে, নিচে **ফিরিয়ে নাও** বার দেখায়। এর মধ্যে ট্যাপ করলে কিছুই সার্ভারে যায় না। |
| সংশোধন | **সম্পাদনা** খুলে প্রশ্ন/অপশন/সঠিক উত্তর/ব্যাখ্যা ঠিক করে **সংশোধনসহ অনুমোদন**। |
| একাধিক শিক্ষক | একই খসড়া দুজন একসাথে রিভিউ করলে প্রথমজনেরটা গণ্য হয় (ডেটাবেসে `FOR UPDATE` লক); দ্বিতীয়জনের কার্ডটি "সম্পন্ন" হিসেবে সরে যায়, কোনো ডুপ্লিকেট প্রশ্ন তৈরি হয় না। |

প্রতিটি সিদ্ধান্ত `content_drafts.reviewed_by / reviewed_at / review_note`-এ অডিট হিসেবে থাকে।

---

# Assigning the Teacher role (English summary)

1. The teacher signs up in the app and verifies their e-mail.
2. Supabase Dashboard → project `ruamhcchaeogodsltskw` → **Authentication → Users** → copy the user's **UID**.
3. **Table Editor → profiles** → filter `user_id = <UID>` → set `role` to `teacher` (or `admin`) → **Save**.
   Or run the SQL `insert … on conflict … do update` snippet above in the **SQL Editor**.
4. No re-login is needed: `private.has_role()` reads `profiles.role` on every request. The teacher reloads the app and sees **Profile → Review queue**.

Learners cannot escalate themselves: `authenticated` has column-level UPDATE only on `display_name, grade_level, preferred_language, avatar_url, daily_goal_minutes` — never on `role` (verified on production, 29 Nov 2026), and every reviewer RPC (`list_content_drafts`, `review_content_draft`) re-checks the role server-side and returns `42501` otherwise.
