-- Controls never enroll contacts or enable sending.
begin;
create table if not exists public.nstp_reporting_preferences (
 identity_id uuid primary key references public.nstp_reporting_businesses(id) on delete restrict,
 excluded boolean not null default true, updated_at timestamptz not null default now()
);
create table if not exists public.nstp_reporting_controls (
 id integer primary key check(id=1),
 minimum_impressions integer not null default 20 check(minimum_impressions between 1 and 100000),
 minimum_clicks integer not null default 1 check(minimum_clicks between 1 and 100000)
);
insert into public.nstp_reporting_controls(id) values(1) on conflict do nothing;
alter table public.nstp_reporting_preferences enable row level security;
alter table public.nstp_reporting_controls enable row level security;
revoke all on public.nstp_reporting_preferences,public.nstp_reporting_controls from public,anon,authenticated;
grant select,insert,update on public.nstp_reporting_preferences,public.nstp_reporting_controls to service_role;
commit;
