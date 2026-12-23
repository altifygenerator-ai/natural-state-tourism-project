do $$begin
 if current_database() <> 'nstp_reporting_fixture' then raise exception 'fixture required'; end if;
 if (select count(*) from public.nstp_reporting_placements where placement_key='city-business-detail')<>1 then raise exception 'Incorrect detail placement count'; end if;
 if not exists(select 1 from public.nstp_reporting_placements where business_id='00000000-0000-4000-8000-000000000071' and site='hotspringsarkansas.org' and page_path='/spa-city-aesthetics-hot-springs' and placement_key='city-business-detail' and placement_type='unverified' and not paid_verified and verified_since is null) then raise exception 'Missing safe detail placement'; end if;
end$$;
