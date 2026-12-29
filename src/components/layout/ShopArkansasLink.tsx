"use client";

import { track } from "@vercel/analytics";

type Placement = "desktop_nav" | "mobile_nav" | "footer";

export default function ShopArkansasLink({ placement, className }: { placement: Placement; className?: string; }) {
  return (
    <a
      href="https://natural-state-illustrated.printify.me/"
      className={className}
      onClick={() => {
        try { track("shop_arkansas_click", { site: "natural-state", placement }); } catch { /* Never interrupt the store link. */ }
      }}
    >
      Shop Arkansas
    </a>
  );
}
