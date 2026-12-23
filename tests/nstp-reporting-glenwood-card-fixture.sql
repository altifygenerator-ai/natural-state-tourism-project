-- Synthetic identities, no real customer records.
do $$begin if current_database() <> 'nstp_reporting_fixture' then raise exception 'fixture required'; end if; end$$;
insert into public.nstp_businesses(id,name,status,category,source_site,featured,placement_type) values
('00000000-0000-4000-8000-000000000091','At Living Water Cabins','active','Lodging','glenwoodarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000092','Swaha Lodge & Marina','active','Lodging','glenwoodarkansas.org',true,'paid'),
('00000000-0000-4000-8000-000000000093','Caddo River Camping & Canoe Rental','active','Lodging','glenwoodarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000094','Caddo River Camping & Canoe Rental','active','Lodging','glenwoodarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000095','At Living Water Cabins','active','Lodging','amityarkansas.org',false,'editorial');
select public.nstp_ensure_central_reporting_placement(id) from public.nstp_businesses
where id in ('00000000-0000-4000-8000-000000000091','00000000-0000-4000-8000-000000000092','00000000-0000-4000-8000-000000000093','00000000-0000-4000-8000-000000000094','00000000-0000-4000-8000-000000000095');
