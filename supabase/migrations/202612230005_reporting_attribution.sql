-- Private attribution, not opens or invented revenue. One fact per report/action.
begin;
create table if not exists public.nstp_reporting_attribution (
 delivery_id uuid not null references public.nstp_reporting_deliveries(id) on delete restrict,
 action text not null check(action in ('listing_engaged','advertising_engaged','inquiry_submitted')),
 recorded_at timestamptz not null default now(),
 primary key(delivery_id,action)
);
alter table public.nstp_reporting_attribution enable row level security;
revoke all on public.nstp_reporting_attribution from public,anon,authenticated;
grant select,insert on public.nstp_reporting_attribution to service_role;
commit;
