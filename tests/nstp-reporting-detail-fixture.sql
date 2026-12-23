-- Test only: seed isolated active and unrelated same-name fixtures.
do $$begin if current_database() <> 'nstp_reporting_fixture' then raise exception 'fixture required'; end if; end$$;
insert into public.nstp_businesses(id,name,status,category,source_site,featured,placement_type) values
('00000000-0000-4000-8000-000000000071','Spa City Aesthetics','active','Spa','hotspringsarkansas.org',true,'paid'),
('00000000-0000-4000-8000-000000000072','Spa City Aesthetics','active','Spa','glenwoodarkansas.org',true,'paid');
select public.nstp_ensure_central_reporting_placement('00000000-0000-4000-8000-000000000071');
select public.nstp_ensure_central_reporting_placement('00000000-0000-4000-8000-000000000072');
