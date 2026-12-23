"use client";
import type { ReactNode, MouseEvent } from "react";

export function reportBusinessMetric(businessId:string,placement:string,event:string){
  fetch("/api/directory/metrics", { method: "POST", headers: { "Content-Type": "text/plain" },
    body: JSON.stringify({ measurement_version:2, business_id:businessId, placement,event,path:window.location.pathname }),
    keepalive: true }).catch(()=>{});
}

export default function ReportingLink({businessId,placement,href,children,className,target,rel,event="website_click"}:{businessId:string;placement:"directory-card"|"business-profile";href:string;children:ReactNode;className?:string;target?:string;rel?:string;event?:"website_click"|"phone_click"}){
  function onClick(e:MouseEvent<HTMLAnchorElement>){if(e.nativeEvent.isTrusted)reportBusinessMetric(businessId,placement,event);}
  function onAuxClick(e:MouseEvent<HTMLAnchorElement>){if(e.button===1&&e.nativeEvent.isTrusted)reportBusinessMetric(businessId,placement,event);}
  return <a href={href} className={className} target={target} rel={rel} onClick={onClick} onAuxClick={onAuxClick}>{children}</a>;
}
