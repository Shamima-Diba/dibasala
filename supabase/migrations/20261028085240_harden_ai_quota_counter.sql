-- Pulled verbatim from the live project (supabase_migrations.schema_migrations
-- version 20261028085240) so the repository matches production.
-- Learners can no longer write their own AI quota counter; only the
-- SECURITY DEFINER consume_ai_quota() RPC mutates it.
alter function public.consume_ai_quota() security definer;
drop policy if exists "learners insert own AI quota" on public.ai_usage_daily;
drop policy if exists "learners update own AI quota" on public.ai_usage_daily;
revoke insert, update on public.ai_usage_daily from authenticated;
