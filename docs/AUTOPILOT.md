# Autopilot — keeping the app updated automatically

The autopilot keeps three things working without anyone touching them: the AI model choice, the external links and the question bank. It can only add content after a human has reviewed it, and it never deploys code.

## Schedules (pg_cron, all times UTC; Dhaka = UTC+6)

| Job | When | What it does |
|---|---|---|
| `dibasala-refund-stale-research` | every 10 min | Refunds tokens and budget for research requests stuck in pending for more than 10 min |
| `dibasala-autopilot-models` | daily 21:00 (03:00 Dhaka) | Lists Gemini models and probes the newest stable Flash-Lite (chat) and Flash (research). Writes the choice to `app_runtime_config`. The edge functions read it (5-min cache), so a retired model cannot break chat |
| `dibasala-autopilot-links` | daily 21:20 | Checks the 80 least-recently-checked links (each link about every 2 days). A link is hidden after 3 consecutive true failures (404/410 or the host is gone) and restored as soon as it answers again. Timeouts and 5xx are inconclusive and never count. Bot-hostile sites are set to `manual` and are never auto-hidden |
| `dibasala-autopilot-content` | Mon and Thu 21:40 | Generates admission MCQs, then a second call answers each one without seeing the key. Only items where both answers agree go to `content_drafts` (pending review). Generation pauses when 150 drafts are waiting |
| `dibasala-housekeeping` | Sun 22:00 | Deletes cron logs older than 14 days and run history older than 90 days |

pg_cron calls the `autopilot` edge function through pg_net. A secret generated inside the database (`private.autopilot_config`) authenticates the call, so the secret never appears in git or in CI.

## Watching the watcher

- `public.system_health()` is a public, read-only RPC. It reports on each task:
  - `degraded` when the last successful run is older than the task's schedule allows (50 h daily, 110 h for Mon/Thu content);
  - `degraded` when the last run failed or has been `running` for more than an hour;
  - `degraded` when research requests are stuck.
- `.github/workflows/autopilot-watch.yml` runs daily at 04:30 Dhaka and checks the health RPC and the site.
  - If something is degraded, it opens or updates an `autopilot` issue.
  - It closes the issue when health recovers.
- Dependabot opens a PR for each dependency update. Patch updates merge automatically, but only when every check on the exact head commit is green. Minor and major updates wait for a human.

## Playbook when the issue opens

1. `select task, status, detail, started_at from public.autopilot_runs order by started_at desc limit 20;`
2. `models` failed: check that the Gemini key is valid. Chat still runs on the built-in fallback model.
3. `links` partial: some sites timed out, so no action is needed unless it repeats.
4. `content` paused with "review backlog": teachers need to clear the review queue in Admission → Review.
5. Stale research: `select private.refund_stale_research();`
6. To run a task now: `select private.autopilot_invoke('models');` (or `'links'` / `'content'`).

## What it deliberately does not do

- It does not publish AI questions without teacher approval. The verifier is the same model family as the generator, so agreement between them is not proof.
- It does not edit the NCTB syllabus. Syllabus changes need a teacher and a migration.
- It does not deploy code. Code ships only through PR → CI → merge.
