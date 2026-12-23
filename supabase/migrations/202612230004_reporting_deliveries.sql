-- Canonical report jobs are intentionally separate from legacy deliveries.
-- No schedule, approvals or recipients are inserted by this migration.
begin;
create table if not exists public.nstp_reporting_deliveries (
 id uuid primary key default gen_random_uuid(),
 month date not null,
 identity_id uuid not null references public.nstp_reporting_businesses(id) on delete restrict,
 business_id uuid not null references public.nstp_businesses(id) on delete restrict,
 contact_id uuid not null,
 email text not null check(length(email) between 3 and 254),
 subject text not null, html text not null, plain_text text not null,
 unsubscribe_url text not null,
 status text not null default 'draft' check(status in ('draft','approved','sending','retry','accepted','cancelled','failed','review_required')),
 approved_at timestamptz, attempts integer not null default 0 check(attempts between 0 and 3),
 first_attempt_at timestamptz, lease_until timestamptz, next_attempt_at timestamptz,
 provider_id text unique, delivery_status text, error_code text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(month,identity_id),
 check(status='draft' or status='cancelled' or approved_at is not null)
);
create index if not exists nstp_reporting_delivery_work on public.nstp_reporting_deliveries(status,next_attempt_at,lease_until);
alter table public.nstp_reporting_deliveries enable row level security;
revoke all on public.nstp_reporting_deliveries from public,anon,authenticated;
grant select,insert,update on public.nstp_reporting_deliveries to service_role;
-- Reservation is atomic. A crashed lease may retry only inside the provider's
-- 24-hour idempotency window, with the exact saved payload and stable key.
create or replace function public.nstp_reserve_reporting_delivery()
returns setof public.nstp_reporting_deliveries
language plpgsql security invoker set search_path='' as $$
declare job_id uuid;
begin
 update public.nstp_reporting_deliveries set status='review_required',error_code='ambiguous_delivery_requires_review',updated_at=now()
 where approved_at is not null and status in ('sending','retry') and first_attempt_at is not null
 and (first_attempt_at<=now()-interval '23 hours' or attempts>=3)
 and (lease_until is null or lease_until<now());
 select id into job_id from public.nstp_reporting_deliveries
 where approved_at is not null and month<date_trunc('month',now() at time zone 'America/Chicago')::date
 and status in ('approved','retry','sending') and attempts<3
 and (next_attempt_at is null or next_attempt_at<=now())
 and (lease_until is null or lease_until<now())
 and (first_attempt_at is null or first_attempt_at>now()-interval '23 hours')
 order by created_at,id for update skip locked limit 1;
 if job_id is null then return; end if;
 return query update public.nstp_reporting_deliveries d set status='sending',attempts=d.attempts+1,
 first_attempt_at=coalesce(d.first_attempt_at,now()),lease_until=now()+interval '2 minutes',updated_at=now()
 where d.id=job_id returning d.*;
end;$$;
revoke all on function public.nstp_reserve_reporting_delivery() from public,anon,authenticated;
grant execute on function public.nstp_reserve_reporting_delivery() to service_role;
commit;
