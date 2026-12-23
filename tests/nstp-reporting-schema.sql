-- Run only after the v2 migration on the disposable fixture.
do $$declare x uuid; y uuid; begin
 if current_database() <> 'nstp_reporting_fixture' then raise exception 'Fixture required'; end if;
 select identity_id into x from public.nstp_reporting_identity_members where business_id='00000000-0000-4000-8000-000000000001';
 select identity_id into y from public.nstp_reporting_identity_members where business_id='00000000-0000-4000-8000-000000000002';
 if x is distinct from y then raise exception 'Verified service identities did not consolidate'; end if;
 select identity_id into x from public.nstp_reporting_identity_members where business_id='00000000-0000-4000-8000-000000000003';
 select identity_id into y from public.nstp_reporting_identity_members where business_id='00000000-0000-4000-8000-000000000004';
 if x is null or y is null or x = y then raise exception 'Unverified duplicate was merged'; end if;
 if (select count(*) from public.nstp_reporting_placements where business_id is not null and site='naturalstatetourismproject.org') <> 8 then raise exception 'Inactive or missing central placements'; end if;
 if (select count(*) from public.nstp_reporting_placements where business_id is null and placement_key='river_view_home_ad') <> 5 then raise exception 'Sponsor coverage'; end if;
 if (select count(*) from public.nstp_reporting_placements where paid_verified)<>0 then raise exception 'Unverified contract included'; end if;
 if (select count(*) from public.nstp_business_interactions) <> 1 then raise exception 'Historical interaction changed'; end if;
 if has_table_privilege('anon','public.nstp_reporting_events','SELECT') or has_table_privilege('authenticated','public.nstp_reporting_events','SELECT') then raise exception 'Public reporting event read'; end if;
 if has_function_privilege('anon','public.nstp_ensure_central_reporting_placement(uuid)','EXECUTE') then raise exception 'Public placement RPC'; end if;
end$$;
set role service_role;
select public.nstp_ensure_central_reporting_placement('00000000-0000-4000-8000-000000000005') as closed_must_be_false;
reset role;
insert into public.nstp_businesses(id,name,website,phone,address,status,category) values('00000000-0000-4000-8000-000000000006','New fixture','https://example.edu/','202-555-0105',null,'active','Other');
set role service_role;
do $$declare p public.nstp_reporting_placements%rowtype;begin
 if public.nstp_ensure_central_reporting_placement('00000000-0000-4000-8000-000000000005') then raise exception 'Closed listing accepted'; end if;
 if not public.nstp_ensure_central_reporting_placement('00000000-0000-4000-8000-000000000006') then raise exception 'New active listing failed'; end if;
 select * into p from public.nstp_reporting_placements where business_id='00000000-0000-4000-8000-000000000006' and placement_key='directory-card';
 if p.placement_type <> 'editorial' then raise exception 'Placement unexpectedly paid'; end if;
 insert into public.nstp_reporting_events(identity_id,placement_id,business_id,site,page_path,placement_key,placement_type,category,event_type,visitor_bucket)
 values(p.identity_id,p.id,p.business_id,p.site,p.page_path,p.placement_key,p.placement_type,p.category,'listing_impression',repeat('a',64));
 insert into public.nstp_reporting_events(identity_id,placement_id,business_id,site,page_path,placement_key,placement_type,category,event_type,visitor_bucket)
 values(p.identity_id,p.id,p.business_id,p.site,p.page_path,p.placement_key,p.placement_type,p.category,'listing_impression',repeat('a',64)) on conflict do nothing;
 if (select count(*) from public.nstp_reporting_events) <> 1 then raise exception 'Duplicate impression'; end if;
 update public.nstp_reporting_placements set placement_type='paid' where id=p.id;
 if (select placement_type from public.nstp_reporting_events limit 1) <> 'editorial' then raise exception 'Past event placement status overwritten'; end if;
end$$;
reset role;
select 'PASS reporting schema: identities, active placements, deduplication and historical isolation' as result;
