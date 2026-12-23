"use client";
import { useEffect } from "react";
export default function ReportEngagement({action}:{action:"listing_engaged"|"advertising_engaged"}){
 useEffect(()=>{
  const campaign=new URLSearchParams(window.location.search).get("report");
  if(!campaign||campaign.length>150)return;
  let recorded=false;
  const interact=(e:Event)=>{
   if(!e.isTrusted||document.visibilityState!=="visible"||recorded)return;
   recorded=true;
   void fetch("/api/directory/report-engagement",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({campaign,action}),keepalive:true}).catch(()=>{});
  };
  window.addEventListener("pointerdown",interact,{passive:true});window.addEventListener("keydown",interact);
  return ()=>{window.removeEventListener("pointerdown",interact);window.removeEventListener("keydown",interact);};
 },[action]);
 return null;
}
