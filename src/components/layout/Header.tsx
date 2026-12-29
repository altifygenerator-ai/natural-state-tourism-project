// src/components/layout/Header.tsx
"use client";

import Image from "next/image";
import Link from "next/link";
import ShopArkansasLink from "./ShopArkansasLink";
import { useEffect, useRef, useState } from "react";

const links = [
  { href: "/about", label: "About" },
  { href: "/network", label: "Our Network" },
  { href: "/businesses", label: "Business Directory" },
  { href: "/advertising", label: "Advertising" },
  { href: "/contact", label: "Contact" },
];

export default function Header() {
  const [scrolled, setScrolled] = useState(false);
  const mobileMenu = useRef<HTMLDetailsElement>(null);
  const mobileSummary = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", handleScroll);
    handleScroll();

    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header className={scrolled ? "site-header is-scrolled" : "site-header"}>
      <div className="site-header-inner">
        <Link href="/" className="site-logo-link">
          <Image
            src="/images/logo.png"
            alt="Natural State Tourism Project logo"
            width={44}
            height={44}
            priority
            className="site-logo"
          />
          <span className="site-logo-text">Natural State Tourism Project</span>
        </Link>

        <nav className="site-nav" aria-label="Main navigation">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="site-nav-link">
              {link.label}
            </Link>
          ))}

          <ShopArkansasLink placement="desktop_nav" className="site-nav-link" />

          <Link href="/advertising" className="site-nav-cta">
            Featured Placement
          </Link>
        </nav>
        <details
          className="site-mobile-menu"
          ref={mobileMenu}
          onKeyDown={(event) => {
            if (event.key === "Escape" && mobileMenu.current?.open) {
              event.preventDefault();
              mobileMenu.current.open = false;
              mobileSummary.current?.focus();
            }
          }}
        >
          <summary className="site-mobile-summary" ref={mobileSummary}>
            Menu <span className="site-mobile-menu-icon" aria-hidden="true">☰</span>
          </summary>
          <nav
            aria-label="Mobile navigation"
            className="site-mobile-nav"
            onClick={(event) => {
              if (event.target instanceof Element && event.target.closest("a") && mobileMenu.current) {
                mobileMenu.current.open = false;
              }
            }}
          >
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="site-nav-link">
                {link.label}
              </Link>
            ))}
            <ShopArkansasLink placement="mobile_nav" className="site-nav-link" />
            <Link href="/advertising" className="site-nav-cta">
              Featured Placement
            </Link>
          </nav>
        </details>
      </div>
    </header>
  );
}