-- Synthetic fixture identities using observed labels, not customer records.
do $$begin if current_database() <> 'nstp_reporting_fixture' then raise exception 'fixture required'; end if; end$$;
insert into public.nstp_businesses(id,name,status,category,source_site,featured,placement_type) values
('00000000-0000-4000-8000-000000000081','MT Savvy Styles Boutique','active','Shopping','hotspringsarkansas.org',true,'paid'),
('00000000-0000-4000-8000-000000000082','Park Ave Vape & Tobacco','active','Shopping','hotspringsarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000083','Park Ave Vape & Tobacco','active','Shopping','hotspringsarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000084','Arrow 6 Coffee Co.','active','Food','glenwoodarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000085','Arrow 6 Coffee Co.','closed','Food','glenwoodarkansas.org',false,'editorial'),
('00000000-0000-4000-8000-000000000086','MT Savvy Styles Boutique','active','Shopping','murfreesboroarkansas.org',false,'editorial');
select public.nstp_ensure_central_reporting_placement(id) from public.nstp_businesses
where id in ('00000000-0000-4000-8000-000000000081','00000000-0000-4000-8000-000000000082','00000000-0000-4000-8000-000000000083','00000000-0000-4000-8000-000000000084','00000000-0000-4000-8000-000000000086');
