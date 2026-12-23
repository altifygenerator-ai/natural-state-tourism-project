-- Synthetic fixture. November 2026 crosses US daylight-saving boundary.
do $$begin if current_database() <> 'nstp_reporting_fixture' then raise exception 'Local fixture required'; end if; end$$;
update public.nstp_reporting_placements set valid_from='2026-10-01T00:00:00Z',verified_since='2026-10-01T00:00:00Z'
 where business_id='00000000-0000-4000-8000-000000000001' and placement_key='directory-card';
insert into public.nstp_reporting_events(identity_id,placement_id,business_id,site,page_path,placement_key,placement_type,paid_verified,category,event_type,visitor_bucket,occurred_at)
select p.identity_id,p.id,p.business_id,p.site,p.page_path,p.placement_key,p.placement_type,p.paid_verified,p.category,'listing_impression',repeat(v.c,64),v.ts::timestamptz
 from public.nstp_reporting_placements p cross join (values ('a','2026-11-01T04:59:59Z'),('b','2026-11-01T05:00:00Z'),('c','2026-12-01T05:59:59Z'),('d','2026-12-01T06:00:00Z')) as v(c,ts)
 where p.business_id='00000000-0000-4000-8000-000000000001' and p.placement_key='directory-card';
set role service_role;
select public.nstp_rollup_reporting_month('2026-11-01');
select public.nstp_rollup_reporting_month('2026-11-01');
reset role;
do $$begin
 if not exists(select 1 from public.nstp_reporting_month_runs where month='2026-11-01' and period_start='2026-11-01T05:00:00Z' and period_end='2026-12-01T06:00:00Z' and event_count=2) then raise exception 'Central month boundary failed'; end if;
 if (select sum(listing_impressions) from public.nstp_reporting_monthly_stats where month='2026-11-01')<>2 then raise exception 'Rollup count or idempotency failed'; end if;
 if (select count(*) from public.nstp_reporting_monthly_stats where month='2026-11-01' and coverage='verified' and listing_impressions=2)<>1 then raise exception 'Verified coverage failed'; end if;
 if has_function_privilege('anon','public.nstp_rollup_reporting_month(date)','EXECUTE') or has_table_privilege('authenticated','public.nstp_reporting_monthly_stats','SELECT') then raise exception 'Unauthorized rollup access'; end if;
end$$;
