"use client";
import {useEffect,useRef,type ReactNode} from "react";
import {reportBusinessMetric} from "./ReportingLink";

/** Count one impression after a listing card stays at least half visible for
 * a continuous second in a foreground tab. No JS support means no impression. */
export default function BusinessListingMonitor({businessId,children,className}:{businessId:string;children:ReactNode;className:string}){
 const card=useRef<HTMLElement>(null);
 const recorded=useRef<string|null>(null);
 useEffect(()=>{
  const node=card.current;
  if(!node||typeof IntersectionObserver==="undefined"||recorded.current===businessId)return;
  let timer:ReturnType<typeof setTimeout>|undefined, halfVisible=false;
  const stop=()=>{if(timer!==undefined)clearTimeout(timer);timer=undefined;};
  const watch=()=>{
   stop();
   if(!halfVisible||document.visibilityState!=="visible"||recorded.current===businessId)return;
   timer=setTimeout(()=>{
    if(halfVisible&&document.visibilityState==="visible"&&recorded.current!==businessId){
     recorded.current=businessId;reportBusinessMetric(businessId,"directory-card","listing_impression");
    }
   },1000);
  };
  const observer=new IntersectionObserver(([entry])=>{halfVisible=Boolean(entry?.isIntersecting&&entry.intersectionRatio>=0.5);watch();},{threshold:[0,0.5]});
  observer.observe(node);document.addEventListener("visibilitychange",watch);
  return()=>{stop();observer.disconnect();document.removeEventListener("visibilitychange",watch);};
 },[businessId]);
 return <article ref={card} className={className}>{children}</article>;
}
