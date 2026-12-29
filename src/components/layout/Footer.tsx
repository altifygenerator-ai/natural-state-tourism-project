import Link from "next/link";
import ShopArkansasLink from "./ShopArkansasLink";

const networkLinks = [
  {
    name: "Hot Springs",
    href: "https://www.hotspringsarkansas.org",
  },
  {
    name: "Glenwood",
    href: "https://www.glenwoodarkansas.org",
  },
  {
    name: "Mount Ida",
    href: "https://www.mountidaarkansas.org",
  },
  {
    name: "Amity",
    href: "https://www.amityarkansas.org",
  },
  {
    name: "Murfreesboro",
    href: "https://www.murfreesboroarkansas.org",
  },
];

const companyLinks = [
  {
    name: "About",
    href: "/about",
  },
  {
    name: "Business Directory",
    href: "/businesses",
  },
  {
    name: "Advertising",
    href: "/advertising",
  },
  {
    name: "Contact",
    href: "/contact",
  },
];

export default function Footer() {
  return (
    <footer className="overflow-hidden bg-[var(--forest-dark)] text-white">
      <div className="mx-auto grid max-w-7xl gap-16 px-6 py-20 md:grid-cols-[1.2fr_0.7fr_0.7fr] md:px-10">
        <div>
          <p className="text-sm font-black uppercase tracking-[0.3em] text-[var(--gold)]">
            Natural State Tourism Project
          </p>

          <h2 className="mt-5 max-w-lg text-4xl font-black tracking-tight">
            Independent Arkansas tourism guide network.
          </h2>

          <p className="mt-6 max-w-xl leading-8 text-white/70">
            Connecting five active local Arkansas guides while helping travelers
            discover useful stops and giving local businesses stronger
            visitor-facing visibility.
          </p>

          <p className="mt-6 text-sm leading-7 text-white/45">
            Natural State Tourism Project is privately owned and is not
            affiliated with the State of Arkansas or any government tourism
            organization.
          </p>
        </div>

        <div>
          <p className="text-sm font-black uppercase tracking-[0.25em] text-[var(--gold)]">
            Network
          </p>

          <div className="mt-6 flex flex-col gap-4">
            {networkLinks.map((link) => (
              <Link
                key={link.name}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-white/70 transition hover:text-[var(--gold)]"
              >
                {link.name} Arkansas Guide
              </Link>
            ))}
          </div>
        </div>

        <div>
          <p className="text-sm font-black uppercase tracking-[0.25em] text-[var(--gold)]">
            Company
          </p>

          <div className="mt-6 flex flex-col gap-4">
            {companyLinks.map((link) => (
              <Link
                key={link.name}
                href={link.href}
                className="text-white/70 transition hover:text-[var(--gold)]"
              >
                {link.name}
              </Link>
            ))}

            <ShopArkansasLink placement="footer" className="text-white/70 transition hover:text-[var(--gold)]" />

            <a
              href="mailto:naturalstatetourismproject@gmail.com"
              className="text-white/70 transition hover:text-[var(--gold)]"
            >
              naturalstatetourismproject@gmail.com
            </a>
          </div>

          <div className="mt-5 flex items-center gap-2 text-sm">
              <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-white/25 text-xs font-black text-white">f</span>
              <a href="https://www.facebook.com/profile.php?id=61589335273364" target="_blank" rel="noopener noreferrer"
                className="font-semibold text-white/80 underline-offset-4 transition hover:text-white hover:underline focus-visible:rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                Follow Natural State on Facebook
              </a>
            </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-6 text-sm text-white/45 md:flex-row md:items-center md:justify-between md:px-10">
          <p>
            © {new Date().getFullYear()} Natural State Tourism Project. All
            rights reserved.
          </p>

          <p>
            Built to support Arkansas towns, tourism, and local businesses.
          </p>

          <a
            href="https://www.hometownwebservicesar.com"
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-white"
          >
            Built by Hometown Web Services
          </a>
        </div>
      </div>
    </footer>
  );
}
