-- Synthetic jobs only. Never run against live data.
do $$begin if current_database()<>'nstp_reporting_fixture' then raise exception 'Local fixture required';end if;end$$;
do $$begin
 if has_table_privilege('anon','public.nstp_reporting_deliveries','SELECT') or has_function_privilege('authenticated','public.nstp_reserve_reporting_delivery()','EXECUTE') or has_table_privilege('anon','public.nstp_reporting_controls','UPDATE') then raise exception 'Unauthorized delivery access';end if;
 if not exists(select 1 from public.nstp_reporting_controls where id=1 and minimum_impressions=20 and minimum_clicks=1) then raise exception 'Default activity controls missing';end if;
end$$;
insert into public.nstp_reporting_deliveries(month,identity_id,business_id,contact_id,email,subject,html,plain_text,unsubscribe_url)
values('2026-11-01','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','fixture@example.test','Fixture report','Fixture HTML','Fixture plain','https://example.test/unsubscribe');
set role service_role;
do $$begin
 if exists(select 1 from public.nstp_reserve_reporting_delivery()) then raise exception 'Draft was reserved without approval';end if;
end$$;
reset role;
do $$begin
 begin
 insert into public.nstp_reporting_deliveries(month,identity_id,business_id,contact_id,email,subject,html,plain_text,unsubscribe_url)
 select month,identity_id,business_id,contact_id,email,subject,html,plain_text,unsubscribe_url from public.nstp_reporting_deliveries;
 raise exception 'Duplicate inserted';
 exception when unique_violation then null;end;
 begin update public.nstp_reporting_deliveries set status='approved';raise exception 'Approved without timestamp';exception when check_violation then null;end;
end$$;
update public.nstp_reporting_deliveries set status='approved',approved_at=now();
set role service_role;
do $$declare j public.nstp_reporting_deliveries;begin
 select * into j from public.nstp_reserve_reporting_delivery();
 if j.id is null or j.attempts<>1 or j.status<>'sending' or j.lease_until<=now() then raise exception 'Lease failed';end if;
 if exists(select 1 from public.nstp_reserve_reporting_delivery()) then raise exception 'Duplicate lease';end if;
end$$;
reset role;
update public.nstp_reporting_deliveries set lease_until=now()-interval '1 minute';
set role service_role;
do $$declare j public.nstp_reporting_deliveries;begin
 select * into j from public.nstp_reserve_reporting_delivery();
 if j.id is null or j.attempts<>2 then raise exception 'Lease did not recover';end if;
end$$;
reset role;
update public.nstp_reporting_deliveries set lease_until=now()-interval '1 minute',first_attempt_at=now()-interval '24 hours';
set role service_role;
do $$begin
 if exists(select 1 from public.nstp_reserve_reporting_delivery()) then raise exception 'Old ambiguous message retried';end if;
 if not exists(select 1 from public.nstp_reporting_deliveries where status='review_required') then raise exception 'Expired idempotency window did not block';end if;
end$$;
reset role;
select 'PASS reporting controls, draft dedup, approvals, delivery lease, retry and cutoff' as result;
