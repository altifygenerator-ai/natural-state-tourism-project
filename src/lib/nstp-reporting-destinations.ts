import { safePublicUrl } from "@/lib/nstp-directory";
import observed from "./nstp-reporting-destinations.json";

type Action = "directions_click" | "booking_click" | "social_click";
type Observed = [string,string,string,string,Action,string];
const registry = observed as Observed[];
// Do not drop identity-bearing query strings (maps query, Facebook profile id,
// booking service id). Browser URL serialization preserves them. For ordinary
// website matching, permit only conventional campaign parameters to differ.
export function exactDestination(raw: string, ignoreCampaign = false) {
  if (!safePublicUrl(raw)) return null;
  const url = new URL(raw);

  if(ignoreCampaign) {
    for(const k of [...url.searchParams.keys()]) if(/^utm_(source|medium|campaign|term|content|id)$/i.test(k)) url.searchParams.delete(k);
  }
  return url.href;
}
export function websiteDestination(raw: string) {
  const url = exactDestination(raw,true);
  if (!url) return null;
  const u=new URL(url);
  if(u.protocol==="https:" || u.protocol==="http:"){
    const h=u.hostname.replace(/^www\./,'');
    // Google destinations, social profiles, and booking platforms must match
    // an explicit source-evidenced action. Never fall back to website counts.
    const platforms=["facebook.com","instagram.com","fb.com","linkedin.com","tiktok.com","twitter.com","x.com","youtube.com","youtu.be","booking.com","booking.mangomint.com","findaplacebooking.com","airbnb.com","vrbo.com"];
    if ((h==="google.com" && u.pathname.startsWith("/maps")) || h==="maps.google.com" || h==="maps.app.goo.gl" ||
      platforms.some(p=>h===p||h.endsWith("."+p))) return null;
    return h+u.pathname.replace(/\/+$/,"")+u.search+u.hash;
  }
  return null;
}
export function observedAction(site:string,path:string,placement:string,name:string,href:string):Action|null {
  const actual=exactDestination(href);
  if(!actual || !name) return null;
  const matches=registry.filter(([s,p,k,n,,dest])=>s===site&&p===path&&k===placement&&n===name&&exactDestination(dest)===actual);
  const events=new Set(matches.map(r=>r[4]));
  return events.size===1 ? [...events][0] : null;
}
