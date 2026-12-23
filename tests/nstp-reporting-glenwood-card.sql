do $$begin
 if current_database() <> 'nstp_reporting_fixture' then raise exception 'fixture required'; end if;
 if (select count(*) from nstp_reporting_placements where business_id='00000000-0000-4000-8000-000000000091' and site='glenwoodarkansas.org' and page_path='/glenwood-ar-cabins' and placement_key='city-listed-card' and placement_type='editorial' and not paid_verified and verified_since is null)<>1 then raise exception 'Unique path missing or non-idempotent'; end if;
 if (select count(*) from nstp_reporting_placements where business_id='00000000-0000-4000-8000-000000000092' and page_path='/glenwood-ar-cabins' and placement_key='city-listed-card' and placement_type='unverified' and not paid_verified and verified_since is null)<>1 then raise exception 'Paid status inferred'; end if;
 if exists(select 1 from nstp_reporting_placements where page_path='/glenwood-ar-cabins' and business_id in ('00000000-0000-4000-8000-000000000093','00000000-0000-4000-8000-000000000094','00000000-0000-4000-8000-000000000095')) then raise exception 'Ambiguous or wrong-site registration'; end if;
end$$;
