/* eslint-disable @typescript-eslint/no-require-imports */
const test=require('node:test'),assert=require('node:assert/strict');
const ts=require('typescript'),fs=require('node:fs'),vm=require('node:vm');
const m={exports:{}}; vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/nstp-reporting-summary.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:m.exports});
const {emptyCounts,summarize,comparePeriods,comparablePlacements}=m.exports;
const fixture=(n,extra={})=>({...emptyCounts(),month:'2026-11-01',identity_id:'business-'+n,placement_id:'placement-'+n,site:'glenwoodarkansas.org',page_path:'/local-business',placement_key:'card',category:'Restaurant',placement_type:'editorial',paid_verified:false,coverage:'verified',listing_impressions:40,website_clicks:8,...extra});
test('consolidates sites and excludes unverified paid from featured counts',()=>{
 const s=summarize([fixture(1),fixture(2,{site:'amityarkansas.org',placement_type:'paid',paid_verified:true}),fixture(3,{placement_type:'paid',paid_verified:false})]);
 assert.equal(s.totals.listing_impressions,120);assert.equal(s.outbound,24);assert.equal(s.featured.listing_impressions,40);assert.equal(s.unverified.listing_impressions,40);assert.equal(s.sites.length,2);assert.equal(s.interactionsPer100Impressions,20);
});
test('incomplete and absent tracking not presented as zero or growth',()=>{
 const a=summarize([fixture(1,{coverage:'partial'})]),b=summarize([]);
 assert.equal(a.coverage,'partial');assert.equal(a.interactionsPer100Impressions,null);assert.equal(b.coverage,'unavailable');assert.equal(comparePeriods(a,b,'website_clicks'),null);
});
test('zero baseline returns absolute change only',()=>{
 const r=comparePeriods(summarize([fixture(1)]),summarize([fixture(2,{website_clicks:0})]),'website_clicks');
 assert.equal(r.change,8);assert.equal(r.percent,null);
});
test('comparisons require distinct verified paid businesses and matching strata',()=>{
 const standard=Array.from({length:10},(_,i)=>fixture(i));
 const paid=Array.from({length:5},(_,i)=>fixture(20+i,{placement_type:'paid',paid_verified:true,listing_impressions:i===4?10000:60,website_clicks:12}));
 assert.equal(comparablePlacements([...standard,...paid.slice(0,3)]).length,0);
 assert.equal(comparablePlacements([...standard,...paid.map(x=>({...x,paid_verified:false}))]).length,0);
 assert.equal(comparablePlacements([...standard,...paid.map(x=>({...x,site:'amityarkansas.org'}))]).length,0);
 const r=comparablePlacements([...standard,...paid])[0];assert.equal(r.paidBusinesses,5);assert.equal(r.impressionDifferencePercent,50);assert.equal(r.interactionDifferencePercent,50);
});
