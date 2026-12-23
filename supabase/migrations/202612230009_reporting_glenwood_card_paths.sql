-- Exact active Glenwood lodging cards, verified current source and compiled/public markup Dec 23.
-- Register only; never backdate measured coverage, paid status, or enrollment.
begin;
with observed(page_path,business_name) as (values
 ('/glenwood-ar-cabins','At Living Water Cabins'),
 ('/glenwood-ar-cabins','Caddo River Camping & Canoe Rental'),
 ('/glenwood-ar-cabins','Swaha Lodge & Marina')
), unique_active as (
 select name,min(id::text)::uuid business_id from public.nstp_businesses
 where source_site='glenwoodarkansas.org' and status='active' group by name having count(*)=1
)
insert into public.nstp_reporting_placements(identity_id,business_id,site,page_path,placement_key,placement_type,category)
select m.identity_id,b.id,b.source_site,o.page_path,'city-listed-card',
case when b.featured or b.placement_type='paid' then 'unverified' else 'editorial' end,b.category
from observed o join unique_active a on a.name=o.business_name
join public.nstp_businesses b on b.id=a.business_id
join public.nstp_reporting_identity_members m on m.business_id=b.id
on conflict do nothing;
commit;
