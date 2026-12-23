"use client";
import { useEffect, useRef } from "react";
import { reportBusinessMetric } from "./ReportingLink";
import { usePathname } from "next/navigation";
type Props = { businessId?: string; placement?: string };
export default function TrafficBeacon({ businessId, placement = "business-profile" }: Props) {
  const path = usePathname();
  const viewed = useRef<string|null>(null);
  useEffect(() => {
    if (!path) return;
    const data = { event: "site_view", path };
    fetch("/api/directory/metrics", { method: "POST", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(data), keepalive: true }).catch(() => {});
  }, [path]);
  useEffect(() => {
    if (!businessId || viewed.current===businessId) return;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const visible=()=>{
      if(timer!==undefined)clearTimeout(timer);
      if(document.visibilityState!=="visible"||viewed.current===businessId)return;
      timer=setTimeout(()=>{
        if(document.visibilityState==="visible"&&viewed.current!==businessId){viewed.current=businessId;reportBusinessMetric(businessId,placement,"profile_view");}
      },1000);
    };
    visible();document.addEventListener("visibilitychange",visible);
    return()=>{if(timer!==undefined)clearTimeout(timer);document.removeEventListener("visibilitychange",visible);};
  }, [businessId, placement]);
  return null;
}
