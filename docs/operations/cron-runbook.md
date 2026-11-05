# Daily cron operations

The daily jobs run as separate Vercel Cron invocations. The old `/api/cron/daily`
fan-out endpoint returns 410 and must not be scheduled. The source of truth for
the schedules is `vercel.json`; `lib/cronJobs.ts` lists the jobs expected by the
admin health view.

## Check a run

Use the protected admin cron status view. Each job is `dispatching` until its
handler returns, then `completed`, `rejected`, or `dispatch_error`. A non-2xx
response, an `ok: false` JSON body, or a nonempty `errors` field is a failure.
The health view stays `running` while later jobs are due and becomes `degraded`
after 13:00 UTC if a scheduled job is still missing. Do not poll `/api/health`
for routine checks: a degraded response can send an incident email.

Use the Vercel Cron Jobs view and function logs to diagnose a missing invocation.
Vercel does not automatically retry failed crons. A per-job Redis lock prevents
concurrent duplicate runs; a successful run remains locked for 26 hours. Failed
or interrupted runs can be retried after the 10-minute lock expires using an
authenticated invocation of that job's own GET endpoint. A 409 response means
the lock is still held and no work was performed. A 503 means the lock or state
could not be recorded; investigate Redis before retrying.

## Replay caution

Data refresh jobs are generally overwrite-oriented, but inspect the failed
job's logs before replaying. `digest`, `onboarding`, and `redis-backup` place a
31-day Redis claim before sending each email. A confirmed claim is skipped on
replay. An unresolved `pending` claim is **not** resent: check Resend's delivery
record and the function logs before manually resolving it. Never delete or
reset a pending claim solely to clear a health warning; the original send may
have succeeded. These claims are not durable if Redis data is lost, and there
is no automatic recipient-level retry. A deployment that changes the schedules
should happen after the last daily job window, then be checked against the next
day's run.

See [Vercel Cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)
and [Vercel Cron failure behavior](https://vercel.com/docs/cron-jobs/manage-cron-jobs).
