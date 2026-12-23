-- Derived monthly facts only. Never backfill synthetic impressions from legacy clicks.
begin;
alter table public.nstp_reporting_placements add column if not exists verified_since timestamptz;
create table if not exists public.nstp_reporting_monthly_stats (
 month date not null,
 identity_id uuid not null references public.nstp_reporting_businesses(id) on delete restrict,
 placement_id uuid not null references public.nstp_reporting_placements(id) on delete restrict,
 site text not null, page_path text not null, placement_key text not null,
 placement_type text not null check(placement_type in ('editorial','paid','unverified')),
 paid_verified boolean not null, category text not null,
 coverage text not null check(coverage in ('unverified','partial','verified')),
 listing_impressions bigint not null, profile_views bigint not null, website_clicks bigint not null,
 phone_clicks bigint not null, email_clicks bigint not null, directions_clicks bigint not null,
 booking_clicks bigint not null, social_clicks bigint not null, spotlight_views bigint not null,
 primary key(month,identity_id,placement_id,placement_type,paid_verified,category)
);
create table if not exists public.nstp_reporting_month_runs (
 month date primary key, period_start timestamptz not null, period_end timestamptz not null,
 placement_rows bigint not null,event_count bigint not null, last_computed_at timestamptz not null default now()
);
alter table public.nstp_reporting_monthly_stats enable row level security;
alter table public.nstp_reporting_month_runs enable row level security;
revoke all on public.nstp_reporting_monthly_stats,public.nstp_reporting_month_runs from public,anon,authenticated;
grant select,insert,update,delete on public.nstp_reporting_monthly_stats,public.nstp_reporting_month_runs to service_role;
create or replace function public.nstp_rollup_reporting_month(p_month date)
returns bigint language plpgsql security invoker set search_path='' as $$
declare first_day date; starts timestamptz; stops timestamptz; n bigint; events bigint;
begin
 first_day := date_trunc('month',p_month)::date;
 if p_month is null or first_day <> p_month or first_day >= date_trunc('month',now() at time zone 'America/Chicago')::date then
  raise exception 'Use first day of a completed Central Time month';
 end if;
 starts := first_day::timestamp at time zone 'America/Chicago';
 stops := (first_day+interval '1 month') at time zone 'America/Chicago';
 perform pg_advisory_xact_lock(hashtext('nstp_reporting_month'),first_day-'2000-01-01'::date);
 delete from public.nstp_reporting_monthly_stats where month=first_day;
 insert into public.nstp_reporting_monthly_stats
 select first_day,p.identity_id,p.id,p.site,p.page_path,p.placement_key,
  coalesce(e.placement_type,p.placement_type),coalesce(e.paid_verified,p.paid_verified),coalesce(e.category,p.category),
  case when not p.active or p.verified_since is null or p.verified_since >= stops then 'unverified'
       when p.verified_since <= starts and p.valid_from <= starts then 'verified'
       else 'partial' end,
  count(*) filter(where e.event_type='listing_impression'),count(*) filter(where e.event_type='profile_view'),
  count(*) filter(where e.event_type='website_click'),count(*) filter(where e.event_type='phone_click'),
  count(*) filter(where e.event_type='email_click'),count(*) filter(where e.event_type='directions_click'),
  count(*) filter(where e.event_type='booking_click'),count(*) filter(where e.event_type='social_click'),
  count(*) filter(where e.event_type='spotlight_view')
 from public.nstp_reporting_placements p
 left join public.nstp_reporting_events e on e.placement_id=p.id and e.occurred_at>=starts and e.occurred_at<stops
 where p.valid_from<stops or e.id is not null
 group by p.id,coalesce(e.placement_type,p.placement_type),coalesce(e.paid_verified,p.paid_verified),coalesce(e.category,p.category);
 get diagnostics n=row_count;
 select count(*) into events from public.nstp_reporting_events where occurred_at>=starts and occurred_at<stops;
 insert into public.nstp_reporting_month_runs(month,period_start,period_end,placement_rows,event_count)
 values(first_day,starts,stops,n,events)
 on conflict(month) do update set period_start=excluded.period_start, period_end=excluded.period_end,
 placement_rows=excluded.placement_rows,event_count=excluded.event_count,last_computed_at=now();
 return n;
end;$$;
revoke all on function public.nstp_rollup_reporting_month(date) from public,anon,authenticated;
grant execute on function public.nstp_rollup_reporting_month(date) to service_role;
commit;
