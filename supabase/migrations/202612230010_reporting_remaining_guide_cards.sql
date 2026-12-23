-- 52 exact unique active same-site path registrations, validated against current source and compiled/live markers on Dec 23. No coverage backdating or paid claims.
begin;
with observed(site,page_path,business_name) as (values
 ('amityarkansas.org','/restaurants','Amity Thrift and Resale'),
 ('amityarkansas.org','/restaurants','Hometown Pizza'),
 ('amityarkansas.org','/restaurants','Slate Rock Brewing'),
 ('amityarkansas.org','/restaurants','Trudy''s'),
 ('mountidaarkansas.org','/cabins','Mountain Harbor Resort & Spa'),
 ('mountidaarkansas.org','/cabins','Safe Harbor Brady Mountain'),
 ('mountidaarkansas.org','/cabins','Shangri-La Resort'),
 ('mountidaarkansas.org','/crystal-mines','Avant Mining / Fisher Mountain'),
 ('mountidaarkansas.org','/crystal-mines','Crystal Vista Recreation Area'),
 ('mountidaarkansas.org','/crystal-mines','Sweet Surrender Crystal Mine'),
 ('mountidaarkansas.org','/crystal-mines','Twin Creek Crystal Mine'),
 ('mountidaarkansas.org','/crystal-mines','Wegner Quartz Crystal Mines'),
 ('mountidaarkansas.org','/crystal-mining','Avant Mining / Fisher Mountain'),
 ('mountidaarkansas.org','/crystal-mining','Crystal Vista Recreation Area'),
 ('mountidaarkansas.org','/crystal-mining','Sweet Surrender Crystal Mine'),
 ('mountidaarkansas.org','/crystal-mining','Twin Creek Crystal Mine'),
 ('mountidaarkansas.org','/crystal-mining','Wegner Quartz Crystal Mines'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Cowhide Cove Recreation Area'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Crater of Diamonds State Park Campground'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Dam Area Campground and Narrows Dam'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Diamond Glamping'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Diamond Hideaway'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Diamond Oaks Inn'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Diamonds Old West Cabins'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Flamingo House Vacation Rental'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Kirby Landing Marina'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Kirby Landing Recreation Area'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Miner’s Camping & Rock Shop'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Murfreesboro RV Park'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Parker Creek Bend Cabins'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Queen of Diamonds Inn'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Samantha’s Timber Inn'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Self Creek Lodge & Marina'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Swaha Lodge & Marina'),
 ('murfreesboroarkansas.org','/murfreesboro-cabins','Yellow Diamond Inn'),
 ('murfreesboroarkansas.org','/murfreesboro-local-businesses','Swaha Lodge & Marina'),
 ('murfreesboroarkansas.org','/murfreesboro-restaurants','Dam Grill at Swaha'),
 ('murfreesboroarkansas.org','/murfreesboro-restaurants','Feed Bin Café'),
 ('murfreesboroarkansas.org','/murfreesboro-restaurants','Lotta Bull BBQ'),
 ('murfreesboroarkansas.org','/murfreesboro-restaurants','Pizza Inn'),
 ('murfreesboroarkansas.org','/murfreesboro-restaurants','Sonic Drive-In'),
 ('murfreesboroarkansas.org','/murfreesboro-restaurants','Telinga''s Mexican Restaurant'),
 ('murfreesboroarkansas.org','/murfreesboro-shopping-supplies','Ace of Diamonds'),
 ('murfreesboroarkansas.org','/murfreesboro-shopping-supplies','Caddo Antiques Gifts and More'),
 ('murfreesboroarkansas.org','/murfreesboro-shopping-supplies','Ceramics by Telinga’s'),
 ('murfreesboroarkansas.org','/murfreesboro-shopping-supplies','Gypsy Underground Flea Market'),
 ('murfreesboroarkansas.org','/murfreesboro-shopping-supplies','Hawkins Variety Store'),
 ('murfreesboroarkansas.org','/murfreesboro-shopping-supplies','Lovejoy Diamond Screens'),
 ('murfreesboroarkansas.org','/murfreesboro-shopping-supplies','Murfreesboro Hardware'),
 ('murfreesboroarkansas.org','/murfreesboro-shopping-supplies','Murfreesboro Mini Mall'),
 ('murfreesboroarkansas.org','/murfreesboro-shopping-supplies','Southern Specialties Fine Jewelry'),
 ('murfreesboroarkansas.org','/murfreesboro-shopping-supplies','The Old Store')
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