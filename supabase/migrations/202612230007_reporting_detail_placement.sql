-- Existing dedicated business page with verified public appointment/directions links.
-- No claims about paid status; no coverage verification or history backdating.
begin;
insert into public.nstp_reporting_placements(identity_id,business_id,site,page_path,placement_key,placement_type,category)
select m.identity_id,b.id,b.source_site,'/spa-city-aesthetics-hot-springs','city-business-detail','unverified',b.category
from public.nstp_businesses b join public.nstp_reporting_identity_members m on m.business_id=b.id
where b.source_site='hotspringsarkansas.org' and b.name='Spa City Aesthetics' and b.status='active'
and (select count(*) from public.nstp_businesses x where x.source_site=b.source_site and x.name=b.name and x.status='active')=1
on conflict do nothing;
commit;
