"use client";
import { useState } from "react";
import type { Summary } from "@/lib/nstp-reporting-summary";
type Business={id:string;display_name:string;summary:Summary;categories:string[];placementTypes:string[];excluded:boolean;eligibility:{eligible:boolean;reason:string}};
type Result={month:string;businesses:Business[];network:Summary;run:unknown[];methodology:string;comparisons:unknown[];eligibleCount:number;deliverySummary:Record<string,number>;controls:{minimum_impressions:number;minimum_clicks:number}};
type Detail={month:string;business:Business;preview:{subject:string;html:string;text:string;previewOnly:boolean}};
function completedMonth(){
 const p=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",year:"numeric",month:"numeric"}).formatToParts(new Date());
 return new Date(Date.UTC(Number(p.find(x=>x.type==="year")?.value),Number(p.find(x=>x.type==="month")?.value)-2,1)).toISOString().slice(0,7);
}
export default function BusinessPerformancePanel(){
 const [month,setMonth]=useState(completedMonth),[search,setSearch]=useState(""),[site,setSite]=useState(""),[result,setResult]=useState<Result|null>(null),[detail,setDetail]=useState<Detail|null>(null),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
 async function load(compute=false,id?:string){
  setBusy(true);setNotice("");
  if(!id){setResult(null);setDetail(null);}
  try{
   const path="/api/directory/admin/performance";
   if(compute){
    const rr=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({month:month+"-01"}),credentials:"same-origin"});
    if(!rr.ok)throw Error("Could not compute month. Reporting migration may not be installed.");
   }
   const r=await fetch(path+"?month="+encodeURIComponent(month+"-01")+(id?"&identity="+encodeURIComponent(id):""),{cache:"no-store",credentials:"same-origin"});
   if(!r.ok)throw Error(r.status===401?"Your admin session expired.":"Reporting data not available.");
   const value=await r.json();if(id)setDetail(value);else setResult(value);
  }catch(err){setNotice(err instanceof Error?err.message:"Reporting request failed");}
  finally{setBusy(false);}
 }
 const [category,setCategory]=useState(""),[placement,setPlacement]=useState("");
 async function update(body:Record<string,unknown>){
  setBusy(true);setNotice("");
  try{
   const r=await fetch("/api/directory/admin/performance",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({...body,month:month+"-01"})});
   const json=await r.json();if(!r.ok)throw Error(json.error||"Unable to update reporting controls");
   await load();setNotice(json.reason||"Reporting preference saved. No email sent.");
  }catch(err){setNotice(err instanceof Error?err.message:"Reporting request failed");}finally{setBusy(false);}
 }
 const sites=result?[...new Set(result.businesses.flatMap(b=>b.summary.sites.map(s=>s.site)))].sort():[];
 const categories=result?[...new Set(result.businesses.flatMap(b=>b.categories))].sort():[];
 const businesses=result?.businesses.filter(b=>b.display_name.toLowerCase().includes(search.toLowerCase())&&(!site||b.summary.sites.some(s=>s.site===site))&&(!category||b.categories.includes(category))&&(!placement||b.placementTypes.includes(placement)))||[];
 const show=(count:number,coverage:Summary["coverage"])=>count>0||coverage==="verified"?count.toLocaleString():"Unavailable";
 function exportCsv(){
  if(!result)return;
  const cell=(v:string|number)=>'"'+String(v).replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"';
  const rows=[["Month","Business","Coverage","Listing impressions","Outbound clicks"],...businesses.map(b=>[result.month,b.display_name,b.summary.coverage,show(b.summary.totals.listing_impressions,b.summary.coverage),show(b.summary.outbound,b.summary.coverage)])];
  const url=URL.createObjectURL(new Blob([rows.map(row=>row.map(cell).join(",")).join("\r\n")],{type:"text/csv"}));const a=document.createElement("a");a.href=url;a.download="nstp-performance-"+result.month+".csv";a.click();URL.revokeObjectURL(url);
 }
 return <section className="mt-10 rounded-xl border border-[#e1e2d7] bg-white p-6">
  <h2 className="font-heading text-2xl font-bold text-[#183527]">Business Performance &amp; Reporting</h2>
  <p className="mt-2 text-sm text-[#627064]">New verified-placement reporting. Historic referral clicks are excluded. Customer emails are disabled.</p>
  <div className="mt-4 flex flex-wrap items-center gap-3">
   <label htmlFor="performance-month" className="text-sm font-semibold">Completed month (Central Time)</label>
   <input id="performance-month" type="month" value={month} max={completedMonth()} onChange={e=>{setMonth(e.target.value);setResult(null);setDetail(null);}} className="rounded-md border p-2" />
   <button disabled={busy||!month} onClick={()=>load()} className="rounded-full border px-4 py-2 font-semibold">View month</button>
   <button disabled={busy||!month} onClick={()=>load(true)} className="rounded-full border px-4 py-2 font-semibold">Compute month (no email)</button>
  </div>
  {notice&&<p role="alert" className="mt-3 text-sm text-red-700">{notice}</p>}
  {result&&<div className="mt-5 space-y-4">
   <p className="text-sm">{result.run.length?"Month computed.":"No rollup yet. Compute this month first."} {result.network.coverage!=="verified"&&"Some or all tracking is unavailable or incomplete."}</p>
   <div className="grid gap-3 sm:grid-cols-3">{[["Canonical identities",result.businesses.length],["Eligible recipients",result.eligibleCount],["Recorded impressions",show(result.network.totals.listing_impressions,result.network.coverage)],["Recorded outbound clicks",show(result.network.outbound,result.network.coverage)]].map(([label,v])=><div key={label} className="rounded-lg bg-[#f4f6ef] p-4"><p className="text-sm">{label}</p><p className="text-2xl font-bold">{v}</p></div>)}</div>
   <div className="grid gap-3 sm:grid-cols-3">{Object.entries(result.deliverySummary).map(([k,v])=><div key={k} className="rounded border p-3"><p className="text-xs">{k.replace(/([A-Z])/g," $1")}</p><p className="font-bold">{v}</p></div>)}</div>
   <p className="text-xs">Engagement is an intentional action on a report-linked page, not a raw email open. Paid upgrades and revenue require verified payment evidence.</p>
   <form key={result.controls.minimum_impressions+"-"+result.controls.minimum_clicks} className="flex flex-wrap items-end gap-3 text-sm" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void update({action:"controls",minImpressions:Number(f.get("impressions")),minClicks:Number(f.get("clicks"))});}}>
    <label>Minimum impressions<input name="impressions" type="number" min="1" max="100000" defaultValue={result.controls.minimum_impressions} required className="block rounded border p-2"/></label>
    <label>Minimum clicks<input name="clicks" type="number" min="1" max="100000" defaultValue={result.controls.minimum_clicks} required className="block rounded border p-2"/></label>
    <button disabled={busy} className="rounded border px-4 py-2">Save thresholds</button>
   </form>
   <p className="text-xs">{result.comparisons.length?"Comparable groups available for manual review.":"Insufficient comparable paid and standard businesses for numerical advertising claims."} {result.methodology}</p>
   <div className="flex flex-wrap gap-3"><input aria-label="Search business" placeholder="Search business" value={search} onChange={e=>setSearch(e.target.value)} className="rounded border p-2"/><select aria-label="Filter site" value={site} onChange={e=>setSite(e.target.value)} className="rounded border p-2"><option value="">All websites</option>{sites.map(s=><option key={s}>{s}</option>)}</select><select aria-label="Filter category" value={category} onChange={e=>setCategory(e.target.value)} className="rounded border p-2"><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select><select aria-label="Filter placement" value={placement} onChange={e=>setPlacement(e.target.value)} className="rounded border p-2"><option value="">All placements</option><option value="featured">Verified featured</option><option value="standard">Standard</option><option value="unverified">Unverified</option></select><button onClick={exportCsv} className="rounded border px-4 py-2">Export CSV</button></div>
   <div className="max-h-[420px] overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Business</th><th>Impressions</th><th>Outbound clicks</th><th>Coverage</th><th>Eligibility</th><th>Report</th><th>Preference</th></tr></thead><tbody>{businesses.map(b=><tr key={b.id} className="border-t"><td className="p-2">{b.display_name}</td><td>{show(b.summary.totals.listing_impressions,b.summary.coverage)}</td><td>{show(b.summary.outbound,b.summary.coverage)}</td><td>{b.summary.coverage}</td><td className="p-2 text-xs">{b.eligibility.reason}</td><td><button disabled={busy} onClick={()=>load(false,b.id)} className="underline">Preview</button>{b.eligibility.eligible&&<button disabled={busy} onClick={()=>update({action:"draft",identity:b.id})} className="block underline">Draft only</button>}</td><td><button disabled={busy} onClick={()=>update({action:"exclude",identity:b.id,excluded:!b.excluded})} className="underline">{b.excluded?"Restore eligibility review":"Exclude"}</button></td></tr>)}</tbody></table></div>
   {detail&&<div className="rounded border p-3"><p className="font-semibold">Preview only: {detail.preview.subject}</p><iframe title="Business report preview" sandbox="" srcDoc={detail.preview.html} className="mt-3 h-[650px] w-full border"/><details><summary>Plain text</summary><pre className="whitespace-pre-wrap text-xs">{detail.preview.text}</pre></details></div>}
  </div>}
 </section>;
}
