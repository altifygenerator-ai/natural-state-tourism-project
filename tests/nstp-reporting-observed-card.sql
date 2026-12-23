do $$begin
 if current_database() <> 'nstp_reporting_fixture' then raise exception 'fixture required'; end if;
 if (select count(*) from public.nstp_reporting_placements
 where business_id='00000000-0000-4000-8000-000000000081' and site='hotspringsarkansas.org' and page_path='/hot-springs-boutiques-shops'
 and placement_key='city-listed-card' and placement_type='unverified' and not paid_verified and verified_since is null)<>1 then raise exception 'Exact path not registered idempotently/unverified'; end if;
 if (select count(*) from public.nstp_reporting_placements
 where business_id='00000000-0000-4000-8000-000000000084' and site='glenwoodarkansas.org' and page_path='/glenwood-ar-shops-supplies'
 and placement_key='city-listed-card' and placement_type='editorial' and not paid_verified and verified_since is null)<>1 then raise exception 'Exact active match lost'; end if;
 if exists(select 1 from public.nstp_reporting_placements where placement_key='city-listed-card'
 and business_id in ('00000000-0000-4000-8000-000000000082','00000000-0000-4000-8000-000000000083','00000000-0000-4000-8000-000000000085','00000000-0000-4000-8000-000000000086')) then raise exception 'Ambiguous, closed, or wrong-site registration'; end if;
end$$;
