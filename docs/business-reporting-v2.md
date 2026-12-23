# Business reporting v2 rollout checklist

## Purpose and status
Extend existing NSTP directory and five city tracking integrations. No billing, contact enrollment or customer email activation. The previous click-only metrics remain available as legacy observations, not verified new reporting data. The new tables must be migrated before deploying code that uses them. Existing outreach, event imports and city navigation are not replaced.

- Verified technical coverage: central directory cards and profiles, existing city directory cards where a registered listing/source page matches, River View homepage placements on five guides and spotlight pages on Glenwood and Mount Ida. Other editorial pages not expressly registered remain unmeasured; no fabricated coverage.
- An impression requires at least 50% visible for at least one second while the tab is foregrounded. One per card per page lifecycle and one per 15-minute server bucket for the same placement/event. These are observations, not unique visitors.
- V2 tracks official-origin/source-path and destination checks; actual human click gestures only on the client. Endpoint validation cannot prove a genuine human in every edge case. Unusual bursts warrant review. No raw IP/UA persisted.
- Separate canonical ID/member mapping. Only confirmed name/domain/phone matches for Red Dirt, Lyn & Lili and Swaha initially consolidated. Ambiguous matches and separate locations preserved.
- River View active source code labels are captured as paid placements, but financial verification is false until actual approved placement records are checked; this prevents unverified comparison samples.
- Reporting is based on complete Central Time months, per-placement snapshots of category and advertising status. Legacy events and GSC impressions excluded. Missing metrics reported unavailable. Coverage must be explicitly verified after instrumentation; do not backdate.
- Paid comparison requires five distinct verified paid and ten standard businesses in the same site/page/placement format/category and month; minimum impression and outbound volume. Uses median, not causal claims. No figures when sample too small.
- Monthly eligibility: claimed verified owner opted in, matching approved contact, no opt-out/bounce/suppression/conflict, at most one eligible address per canonical business, activity thresholds for free listings. Paid reporting still honors consent.
- Drafts contain immutable rendered HTML/plain text, a signed unsubscribe link and signed opaque report campaign. Approval flags must all be on and each job approved before reservation; worker remains **unscheduled**. No approval endpoint. Draft or preview generation sends nothing. No automatic report enrollment.
- Attribution records intentional engagement on report-linked pages and successful contact inquiries (not email opens or raw scanner requests). Conversion/retention/revenue require separately verified business agreements and payment data; do not infer them from clicks.

## Rollout and recovery
1. Verify existing project/database and baseline Git SHAs. Apply additive migration 001 through 006 in sequence (only new tables/functions, no historical event edits). Keep all customer send flags OFF. Verify RLS and counts.
2. Stage central app, run GitHub CI and inspect review. Deploy central app first. Verify admin access and public noncontact output, without generating test rows in production statistics. Verify sites still work.
3. Deploy city PRs after central tracker endpoint is ready. Verify nonblocking instrumentation and source page boundaries in isolated test fixtures. Production coverage registration requires review; only set verified_since for actually verified placements from that date.
4. Validate monthly rollup and dashboard with completed periods and controlled test businesses; enable non-delivery rollup flag only when safe and approved infrastructure is in place.
5. Before customer sends, obtain explicit approval of free/paid templates, eligibility, recipient summary, methodology, monthly schedule, actual Resend limits/cost and verified postal/sender values. No delivery schedule installed until then.
6. For rollback, revert individual code changes to prior commit, leaving additive data tables untouched to preserve audit history. Disable rollup and all reporting delivery flags. Existing outreach flags must not change.

## Testing
- All five city source type checks passed in initial implementation. Build checks underway; browser tests outstanding.
- Central type checks, lint (two pre-existing img warnings), prior full builds and unit tests. CI covers actual PostgreSQL 16 fixture migrations; synthetic local fixtures pass identity, RLS, deduplication, Central Time DST month boundaries, idempotent rollup, draft uniqueness, approval, retry lease and expiry.
- Provider worker mocked tests cover disabled flags, exact saved payload and idempotency, suppression, retry, permanent failure, exhaustion, preview-only draft.
- Production deployments and actual delivery remain unverified; no customer messages sent.

## Guide placement evidence expansion
Read-only public HTML audit on December 23, 2026 returned 200 for 19 guide URLs and matched 221 exact site/page/business-heading combinations across 183 of 209 existing directory records. Migration 006 registers those source paths, except the Bathhouse Row editorial heading that is not an individual listing card only when the active business name is unique on that exact source site. It leaves all existing rows and advertising status unchanged and does not mark coverage verified. The Hot Springs primary restaurant, cabin, hotel, spa and directory featured cards, and Glenwood featured directory cards, now carry explicit measurement markers. Other cards still need browser/production verification. No claims or historical backfill.

### Outbound destination audit
Read-only public HTML audit of the nineteen registered guide URLs observed 62
named-card directions links and three named-card links to specific Facebook
pages, including links labeled “Website” whose actual destination is social.
The dedicated Spa City Aesthetics page has explicit Book Consultation and Get
Directions links; its separate detail placement is registered but unverified
until runtime validation. The registry binds exact href, source site, path,
placement and business name. The server chooses the action, never a client
claim; preserves identity-bearing query strings and rejects unregistered map,
social and booking destinations rather than counting them as websites. Ordinary
website matching retains query values except defined UTM campaign fields.
No suitable named public email links were established; those remain unavailable.
Dynamic booking inventory links are excluded unless exact stable identity and
destination evidence can be independently registered. No historical backfill,
paid status change, or collection coverage verification is implied.

## Production rollout — December 23, 2026
- Additive migrations 001–007 applied together atomically; duplicate-schema guard avoids re-running an uncertain migration. Verified ten RLS-protected tables, no anon/authenticated reads, 209 original listings and 3,629 unchanged legacy interactions at migration time. 209 members map to 200 identities, with the distinct River View sponsor addition. 792 placement rows registered; zero coverage dates or verified paid contracts initially. Customer preferences and deliveries empty.
- Central PR #21 merged, application and all five city PRs merged after CI/preview success. All six production Vercel statuses success. Actual public central pages and unauthorized reporting API verified, official site CORS preflight accepted, invalid synthetic v2 event rejected without creating a metric. 219 exact public city card markers confirmed across the previously observed guide pages, all five sponsor homepage markers served, and Spa City Aesthetics dedicated action markup served. This is structural verification, not evidence that all visitors have recorded events.
- Monthly aggregation only: the existing Supabase pg_cron project has the documented `supabase/operational/reporting-monthly-rollup-only.sql` job. Its two UTC candidate times select 9 AM Central whether daylight saving is active, and retry the next day for a missing prior-month snapshot. It directly calls the same private rollup function. No recipient enrollment, outbound delivery, or provider activity. Existing outreach job unchanged.
- Before declaring measurement production-ready, confirm genuine incoming event rows and register coverage dates only for placements actually verified. Registration is not measurement coverage. The separate environment rollup flag is not needed for the database-only daily retry; customer report delivery worker stays unscheduled. A November snapshot, if generated before data collection began, is unavailable and must not be reported as zero exposure.
- Recovery: disable only the new database job using `select cron.unschedule('nstp-reporting-monthly-rollup');` if needed; preserve legacy job and additive tables. Rollup is repeatable, with no mail or billing action.
