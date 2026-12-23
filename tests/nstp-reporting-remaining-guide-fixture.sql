-- Synthetic same-site labels and collision cases.
do $$begin if current_database() <> 'nstp_reporting_fixture' then raise exception 'fixture required'; end if; end$$;
insert into public.nstp_businesses(id,name,status,category,source_site,featured,placement_type) values
('00000000-0000-4000-8000-000000000101','Hometown Pizza','active','Food','amityarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000102','Mountain Harbor Resort & Spa','active','Lodging','mountidaarkansas.org',true,'paid'),
('00000000-0000-4000-8000-000000000103','Avant Mining / Fisher Mountain','active','Activities','mountidaarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000104','Swaha Lodge & Marina','active','Lodging','murfreesboroarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000105','Diamond Glamping','active','Lodging','murfreesboroarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000106','Diamond Glamping','active','Lodging','murfreesboroarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000107','Trudy''s','closed','Food','amityarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000108','Hometown Pizza','active','Food','glenwoodarkansas.org',false,'editorial');
select public.nstp_ensure_central_reporting_placement(id) from public.nstp_businesses where id in (
'00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000103','00000000-0000-4000-8000-000000000104','00000000-0000-4000-8000-000000000105','00000000-0000-4000-8000-000000000106','00000000-0000-4000-8000-000000000108');
