-- Disposable database only. No live business or visitor contact records.
do $$begin if current_database() <> 'nstp_reporting_fixture' then raise exception 'Local NSTP reporting fixture required'; end if; end$$;
create role anon; create role authenticated; create role service_role bypassrls;
create table public.nstp_businesses(id uuid primary key,name text not null,website text,phone text,address text,status text not null,category text not null,source_site text,listing_url text,featured boolean not null default false,placement_type text not null default 'editorial');
create table public.nstp_business_interactions(id bigint primary key,event_type text not null);
insert into public.nstp_business_interactions values(1,'website_click');
insert into public.nstp_businesses(id,name,website,phone,address,status,category) values
('00000000-0000-4000-8000-000000000001','Red Dirt Property Services LLC','https://example.com/','202-555-0101',null,'active','Local Services'),
('00000000-0000-4000-8000-000000000002','Red Dirt Property Services LLC','https://www.example.com/area','202-555-0101',null,'active','Local Services'),
('00000000-0000-4000-8000-000000000003','Different Business','https://example.org/','202-555-0102','123 Example Street','active','Food'),
('00000000-0000-4000-8000-000000000004','Different Business','https://example.org/other','202-555-0103','124 Example Street','active','Food'),
('00000000-0000-4000-8000-000000000005','Closed fixture','https://example.net/','202-555-0104',null,'closed','Other');
grant select on public.nstp_businesses to service_role;

update public.nstp_businesses set source_site='glenwoodarkansas.org',listing_url='https://www.glenwoodarkansas.org/glenwood-local-services' where id='00000000-0000-4000-8000-000000000001';
