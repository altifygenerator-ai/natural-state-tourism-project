-- Disposable fixture only: observed source name resolves to one exact active site match.
do $$begin
 if current_database() <> 'nstp_reporting_fixture' then raise exception 'fixture required'; end if;
 if not exists(select 1 from public.nstp_reporting_placements where business_id='00000000-0000-4000-8000-000000000001' and site='glenwoodarkansas.org' and page_path='/local-business' and placement_key='city-listed-card' and not paid_verified) then raise exception 'Missing verified source directory placement'; end if;
 if exists(select 1 from public.nstp_reporting_placements where business_id='00000000-0000-4000-8000-000000000002' and placement_key='city-listed-card') then raise exception 'Unrelated site assigned'; end if;
end$$;
