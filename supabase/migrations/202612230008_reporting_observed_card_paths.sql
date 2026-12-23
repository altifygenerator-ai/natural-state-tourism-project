-- Add only exact card markers observed in existing production HTML on Dec 23, 2026.
-- No historical events, verification timestamps, recipients or paid status are changed.
begin;
with observed(site,page_path,business_name) as (values
 ('glenwoodarkansas.org','/glenwood-ar-shops-supplies','Arrow 6 Coffee Co.'),
 ('glenwoodarkansas.org','/glenwood-ar-shops-supplies','Buck''s Pharmacy & Gifts'),
 ('glenwoodarkansas.org','/glenwood-ar-shops-supplies','Family Dollar Glenwood'),
 ('glenwoodarkansas.org','/glenwood-ar-shops-supplies','Flavor-Licious Glenwood'),
 ('glenwoodarkansas.org','/glenwood-ar-shops-supplies','Glenwood Auto Parts'),
 ('glenwoodarkansas.org','/glenwood-ar-shops-supplies','Glenwood Florist & Gifts'),
 ('glenwoodarkansas.org','/glenwood-ar-shops-supplies','Mercado Restaurant'),
 ('glenwoodarkansas.org','/glenwood-local-services','Bear Creek UTV Rentals & Repair LLC'),
 ('glenwoodarkansas.org','/glenwood-local-services','Farmers Bank & Trust Glenwood'),
 ('glenwoodarkansas.org','/glenwood-local-services','Glenwood Florist & Gifts'),
 ('glenwoodarkansas.org','/glenwood-local-services','Southern Bancorp Glenwood'),
 ('glenwoodarkansas.org','/glenwood-local-services','Wright’s Food Center'),
 ('glenwoodarkansas.org','/glenwood-outdoor-businesses','Bard Springs Recreation Area'),
 ('glenwoodarkansas.org','/glenwood-outdoor-businesses','Bear Creek UTV Rentals & Repair LLC'),
 ('glenwoodarkansas.org','/glenwood-outdoor-businesses','Collier Springs Day Use Area'),
 ('glenwoodarkansas.org','/glenwood-outdoor-businesses','John Benjamin Fishing Pond'),
 ('glenwoodarkansas.org','/glenwood-outdoor-businesses','Little Missouri Falls'),
 ('glenwoodarkansas.org','/glenwood-outdoor-businesses','Swaha Lodge & Marina'),
 ('hotspringsarkansas.org','/hot-springs-attractions','Bathhouse Row'),
 ('hotspringsarkansas.org','/hot-springs-attractions','Crystal Ridge Distillery'),
 ('hotspringsarkansas.org','/hot-springs-attractions','Fordyce Bathhouse Visitor Center'),
 ('hotspringsarkansas.org','/hot-springs-attractions','Hot Springs Mountain Tower'),
 ('hotspringsarkansas.org','/hot-springs-attractions','Magic Springs Theme and Water Park'),
 ('hotspringsarkansas.org','/hot-springs-attractions','Mid-America Science Museum'),
 ('hotspringsarkansas.org','/hot-springs-attractions','National Park Duck Tours'),
 ('hotspringsarkansas.org','/hot-springs-attractions','The Gangster Museum of America'),
 ('hotspringsarkansas.org','/hot-springs-boutiques-shops','MT Savvy Styles Boutique'),
 ('hotspringsarkansas.org','/hot-springs-boutiques-shops','Park Ave Vape & Tobacco'),
 ('hotspringsarkansas.org','/hot-springs-local-services','Greenway Outfitters'),
 ('hotspringsarkansas.org','/hot-springs-local-services','Parkside Cycle'),
 ('hotspringsarkansas.org','/hot-springs-local-services','The Electric Strawberry'),
 ('hotspringsarkansas.org','/hot-springs-outdoor-businesses','Adventureworks Hot Springs'),
 ('hotspringsarkansas.org','/hot-springs-outdoor-businesses','Cedar Glades Park'),
 ('hotspringsarkansas.org','/hot-springs-outdoor-businesses','Safe Harbor Brady Mountain'),
 ('hotspringsarkansas.org','/local-businesses','Arkansas Alligator Farm & Petting Zoo'),
 ('hotspringsarkansas.org','/local-businesses','Black Ribbon Books'),
 ('hotspringsarkansas.org','/local-businesses','Bricks & Minifigs Hot Springs'),
 ('hotspringsarkansas.org','/local-businesses','Crystal Ridge Distillery'),
 ('hotspringsarkansas.org','/local-businesses','Funtrackers Family Fun Park'),
 ('hotspringsarkansas.org','/local-businesses','Go Foto Yourselfie Studio'),
 ('hotspringsarkansas.org','/local-businesses','Golden Feather'),
 ('hotspringsarkansas.org','/local-businesses','Greenway Outfitters'),
 ('hotspringsarkansas.org','/local-businesses','Hot Springs Mountain Tower'),
 ('hotspringsarkansas.org','/local-businesses','Hot Springs Off-Road Park'),
 ('hotspringsarkansas.org','/local-businesses','Lake Ouachita State Park'),
 ('hotspringsarkansas.org','/local-businesses','Lucky Finds'),
 ('hotspringsarkansas.org','/local-businesses','Maxwell Blade Theatre of Magic'),
 ('hotspringsarkansas.org','/local-businesses','Mid-America Science Museum'),
 ('hotspringsarkansas.org','/local-businesses','Mosaic Madness'),
 ('hotspringsarkansas.org','/local-businesses','National Park Duck Tours'),
 ('hotspringsarkansas.org','/local-businesses','Podunk Annie''s'),
 ('hotspringsarkansas.org','/local-businesses','Retroverse Museum'),
 ('hotspringsarkansas.org','/local-businesses','Run Stop'),
 ('hotspringsarkansas.org','/local-businesses','Static on Ouachita'),
 ('hotspringsarkansas.org','/local-businesses','The Gangster Museum of America'),
 ('hotspringsarkansas.org','/local-businesses','Tiny Town')
), unique_active as (
 select source_site,name,min(id::text)::uuid business_id
 from public.nstp_businesses where status='active'
 group by source_site,name having count(*)=1
)
insert into public.nstp_reporting_placements(identity_id,business_id,site,page_path,placement_key,placement_type,category)
 select m.identity_id,b.id,o.site,o.page_path,'city-listed-card',
 case when b.featured or b.placement_type='paid' then 'unverified' else 'editorial' end,b.category
 from observed o join unique_active a on a.source_site=o.site and a.name=o.business_name
 join public.nstp_businesses b on b.id=a.business_id
 join public.nstp_reporting_identity_members m on m.business_id=b.id
 on conflict do nothing;
commit;
