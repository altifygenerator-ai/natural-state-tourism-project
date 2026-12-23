import type { Summary } from "@/lib/nstp-reporting-summary";
export type OwnerPreference={business_id:string;email:string;monthly_report_opt_in:boolean};
export type IdentityMember={identity_id:string;business_id:string};
export type ContactRecord={id:string;business_id:string;email:string;review_status:string};
export type BusinessStatus={id:string;status:string};
export type RecipientDecision={eligible:boolean;reason:string;recipient?:{email:string;businessId:string;contactId:string}};
const denied=(reason:string):RecipientDecision=>({eligible:false,reason});
function normalize(email:string){return email.trim().toLowerCase();}
function valid(email:string){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<=254;}
export function recipientDecision(input:{identity:string;members:IdentityMember[];owners:OwnerPreference[];contacts:ContactRecord[];businesses:BusinessStatus[];suppressed:string[];summary:Summary;paid:boolean;minImpressions:number;minClicks:number;excluded:boolean}):RecipientDecision {
 if(input.excluded)return denied("Administrator excluded this business");
 const ids=new Set(input.members.filter(m=>m.identity_id===input.identity).map(m=>m.business_id));
 const active=new Set(input.businesses.filter(b=>ids.has(b.id)&&b.status==="active").map(b=>b.id));
 if(!active.size)return denied("No active verified member listing");
 const owners=input.owners.filter(o=>active.has(o.business_id));
 if(!owners.length)return denied("No verified business owner");
 const opted=owners.filter(o=>o.monthly_report_opt_in&&valid(normalize(o.email)));
 if(!opted.length)return denied("No valid opted-in owner email");
 const suppress=new Set(input.suppressed.map(normalize));
 const bad=new Set(input.contacts.filter(c=>["bounced","unsubscribed","complained","invalid","rejected","suppressed"].includes(c.review_status)).map(c=>normalize(c.email)));
 const candidates=opted.filter(o=>!suppress.has(normalize(o.email))&&!bad.has(normalize(o.email))
  // A conflicting explicit opt-out on a second canonical member wins.
  &&!owners.some(other=>!other.monthly_report_opt_in&&normalize(other.email)===normalize(o.email)));
 if(!candidates.length)return denied("Suppressed, invalid, or conflicting reporting preference");
 const unique=new Set(candidates.map(o=>normalize(o.email)));
 if(unique.size!==1)return denied("Multiple opted-in owners; select a primary recipient before delivery");
 const owner=candidates.sort((a,b)=>a.business_id.localeCompare(b.business_id))[0];
 const email=normalize(owner.email);
 const contact=input.contacts.find(c=>active.has(c.business_id)&&normalize(c.email)===email&&c.review_status==="approved");
 if(!contact)return denied("No approved matching contact for unsubscribe");
 if(!input.paid&&(input.summary.coverage!=="verified"||input.summary.totals.listing_impressions<input.minImpressions&&input.summary.outbound<input.minClicks))
  return denied("Incomplete tracking or below free-listing activity threshold");
 return {eligible:true,reason:"Verified owner, opt-in, approved contact, no suppression",recipient:{email,businessId:owner.business_id,contactId:contact.id}};
}
