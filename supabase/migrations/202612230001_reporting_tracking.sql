-- V2 reporting facts. Existing click rows are intentionally unmodified.
-- This migration creates no outbound delivery job or recipient opt-in.
begin;
create table if not exists public.nstp_reporting_businesses (
 id uuid primary key default gen_random_uuid(),
 display_name text not null,
 identity_key text unique,
 created_at timestamptz not null default now()
);
create table if not exists public.nstp_reporting_identity_members (
 business_id uuid primary key references public.nstp_businesses(id) on delete restrict,
 identity_id uuid not null references public.nstp_reporting_businesses(id) on delete restrict,
 evidence text not null check(evidence in ('existing_listing','verified_merge')),
 linked_at timestamptz not null default now()
);
-- One identity per existing listing by default; ambiguous names are not merged.
insert into public.nstp_reporting_businesses(id,display_name)
 select id,name from public.nstp_businesses on conflict(id) do nothing;
insert into public.nstp_reporting_identity_members(business_id,identity_id,evidence)
 select id,id,'existing_listing' from public.nstp_businesses on conflict(business_id) do nothing;
-- Initial verified cross-site identities: exact name, domain and valid matching
-- phone (and address when present). These three businesses were checked in the
-- existing directory; no general same-name merging, no original listing edits.
with candidates as (
 select id,name,lower(regexp_replace(split_part(regexp_replace(website,'^https?://',''), '/',1),'^www\.','')) as host,
 right(regexp_replace(phone,'\D','','g'),10) as phone_key, nullif(trim(address),'') as address_key
 from public.nstp_businesses
 where name in ('Lyn & Lili''s Tidy House','Red Dirt Property Services LLC','Swaha Lodge & Marina')
 and website is not null and phone is not null
), verified as (
 select name, min(id::text)::uuid canonical_id from candidates
 group by name having count(*) > 1 and count(distinct host)=1 and count(distinct phone_key)=1
 and min(length(phone_key))=10 and count(distinct address_key)<=1
 and count(*)=(select count(*) from public.nstp_businesses b where b.name=candidates.name)
)
update public.nstp_reporting_identity_members m set identity_id=v.canonical_id,evidence='verified_merge'
 from candidates c join verified v on v.name=c.name where m.business_id=c.id and m.evidence='existing_listing';
create table if not exists public.nstp_reporting_placements (
 id uuid primary key default gen_random_uuid(),
 identity_id uuid not null references public.nstp_reporting_businesses(id) on delete restrict,
 business_id uuid references public.nstp_businesses(id) on delete restrict,
 site text not null check(site in ('naturalstatetourismproject.org','glenwoodarkansas.org','hotspringsarkansas.org','mountidaarkansas.org','murfreesboroarkansas.org','amityarkansas.org')),
 page_path text not null check(length(page_path) between 1 and 200 and left(page_path,1)='/'),
 placement_key text not null check(placement_key ~ '^[a-z0-9._-]{1,60}$'),
 placement_type text not null check(placement_type in ('editorial','paid','unverified')),
 paid_verified boolean not null default false,
 category text not null,
 active boolean not null default true,
 valid_from timestamptz not null default now(),
 unique nulls not distinct(identity_id,business_id,site,page_path,placement_key)
);
-- On the central directory these are ordinary listings, never proof of a paid city placement.
insert into public.nstp_reporting_placements(identity_id,business_id,site,page_path,placement_key,placement_type,category)
 select m.identity_id,b.id,'naturalstatetourismproject.org','/businesses','directory-card','editorial',b.category
 from public.nstp_businesses b join public.nstp_reporting_identity_members m on m.business_id=b.id
 where b.status='active' on conflict do nothing;
insert into public.nstp_reporting_placements(identity_id,business_id,site,page_path,placement_key,placement_type,category)
 select m.identity_id,b.id,'naturalstatetourismproject.org','/businesses/'||b.id::text,'business-profile','editorial',b.category
 from public.nstp_businesses b join public.nstp_reporting_identity_members m on m.business_id=b.id
 where b.status='active' on conflict do nothing;
-- Seed city card placements only from the existing verified directory URLs.
-- A listed city guide location is not proof of paid placement. Other unregistered
-- pages remain unmeasured until the corresponding source placements are audited.
insert into public.nstp_reporting_placements(identity_id,business_id,site,page_path,placement_key,placement_type,category)
 select m.identity_id,b.id,b.source_site,
 coalesce(nullif(split_part(split_part(regexp_replace(b.listing_url,'^https?://[^/]+',''),'?',1),'#',1),''),'/'),
 'city-listed-card',case when b.featured or b.placement_type='paid' then 'unverified' else 'editorial' end,b.category
 from public.nstp_businesses b join public.nstp_reporting_identity_members m on m.business_id=b.id
 where b.status='active' and b.source_site in ('glenwoodarkansas.org','hotspringsarkansas.org','mountidaarkansas.org','murfreesboroarkansas.org','amityarkansas.org')
 and b.listing_url ~ '^https://' and regexp_replace(lower(split_part(regexp_replace(b.listing_url,'^https://',''),'/',1)),'^www\.','')=b.source_site
 on conflict do nothing;
-- The deployed homepage ad components explicitly label River View as paid on
-- these guides. Separate identity avoids creating a new public directory entry.
-- Contract/payment verification is intentionally false until approved records
-- confirm each placement; no paid comparison sample can use them yet.
insert into public.nstp_reporting_businesses(display_name,identity_key)
 values ('River View Cabins & Canoes','river-view-cabins-canoes') on conflict(identity_key) do nothing;
insert into public.nstp_reporting_placements(identity_id,business_id,site,page_path,placement_key,placement_type,paid_verified,category)
 select b.id,null,s.site,'/','river_view_home_ad','paid',false,'Accommodations'
 from public.nstp_reporting_businesses b cross join (values ('hotspringsarkansas.org'),('glenwoodarkansas.org'),('mountidaarkansas.org'),('murfreesboroarkansas.org'),('amityarkansas.org')) s(site)
 where b.identity_key='river-view-cabins-canoes' on conflict do nothing;
-- Existing Glenwood/Mount Ida spotlight pages. Independent of homepage ad placement.
insert into public.nstp_reporting_placements(identity_id,business_id,site,page_path,placement_key,placement_type,paid_verified,category)
 select b.id,null,s.site,'/river-view-cabins','river_view_spotlight','unverified',false,'Accommodations'
 from public.nstp_reporting_businesses b cross join (values ('glenwoodarkansas.org'),('mountidaarkansas.org')) s(site)
 where b.identity_key='river-view-cabins-canoes' on conflict do nothing;
create index if not exists nstp_reporting_placement_lookup on public.nstp_reporting_placements(business_id,site,page_path,placement_key) where active;
create table if not exists public.nstp_reporting_events (
 id bigint generated always as identity primary key,
 identity_id uuid not null references public.nstp_reporting_businesses(id) on delete restrict,
 placement_id uuid not null references public.nstp_reporting_placements(id) on delete restrict,
 business_id uuid references public.nstp_businesses(id) on delete restrict,
 site text not null,
 page_path text not null,
 placement_key text not null,
 placement_type text not null check(placement_type in ('editorial','paid','unverified')),
 paid_verified boolean not null default false,
 category text not null,
 event_type text not null check(event_type in ('listing_impression','profile_view','website_click','phone_click','email_click','directions_click','booking_click','social_click','spotlight_view')),
 visitor_bucket text not null check(visitor_bucket ~ '^[a-f0-9]{64}$'),
 occurred_at timestamptz not null default now(),
 unique(placement_id,event_type,visitor_bucket)
);
create index if not exists nstp_reporting_events_identity_time on public.nstp_reporting_events(identity_id,occurred_at);
create index if not exists nstp_reporting_events_time on public.nstp_reporting_events(occurred_at);
alter table public.nstp_reporting_businesses enable row level security;
alter table public.nstp_reporting_identity_members enable row level security;
alter table public.nstp_reporting_placements enable row level security;
alter table public.nstp_reporting_events enable row level security;
revoke all on public.nstp_reporting_businesses,public.nstp_reporting_identity_members,public.nstp_reporting_placements,public.nstp_reporting_events from public,anon,authenticated;
grant select,insert,update on public.nstp_reporting_businesses,public.nstp_reporting_identity_members,public.nstp_reporting_placements to service_role;
grant select,insert on public.nstp_reporting_events to service_role;
grant usage,select on sequence public.nstp_reporting_events_id_seq to service_role;
-- Newly listed businesses get ordinary central placements on demand; this never
-- grants paid placement or reporting consent. Identity is never merged by name.
create or replace function public.nstp_ensure_central_reporting_placement(p_business_id uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare b public.nstp_businesses%rowtype; canonical uuid;
begin
 select * into b from public.nstp_businesses where id=p_business_id and status='active';
 if not found then return false; end if;
 insert into public.nstp_reporting_businesses(id,display_name) values(b.id,b.name) on conflict(id) do nothing;
 insert into public.nstp_reporting_identity_members(business_id,identity_id,evidence) values(b.id,b.id,'existing_listing') on conflict(business_id) do nothing;
 select identity_id into canonical from public.nstp_reporting_identity_members where business_id=b.id;
 insert into public.nstp_reporting_placements(identity_id,business_id,site,page_path,placement_key,placement_type,category)
 values(canonical,b.id,'naturalstatetourismproject.org','/businesses','directory-card','editorial',b.category),
       (canonical,b.id,'naturalstatetourismproject.org','/businesses/'||b.id::text,'business-profile','editorial',b.category)
 on conflict do nothing;
 return true;
end;$$;
revoke all on function public.nstp_ensure_central_reporting_placement(uuid) from public,anon,authenticated;
grant execute on function public.nstp_ensure_central_reporting_placement(uuid) to service_role;
commit;
