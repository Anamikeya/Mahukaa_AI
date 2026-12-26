import Link from "next/link";
import { Logo } from "./ui";

export const SiteHeader = ({ dark }: { dark?: boolean }) => (
  <header className={dark ? "on-dark bg-night text-white" : "border-b border-line"}>
    <div className="wrap flex min-h-16 items-center justify-between gap-4">
      <Logo light={dark} />
      <nav className="flex items-center gap-4 sm:gap-6" aria-label="Main"><Link href="/brands" className="hover:underline">For brands</Link><Link href="/docs" className="hover:underline max-sm:hidden">Developers</Link><Link href="/tryon" className={`btn ${dark ? "btn-light" : ""}`}>Open wardrobe</Link></nav>
    </div>
  </header>
);
export const SiteFooter = () => (
  <footer className="mt-20 border-t border-line py-8 text-muted"><div className="wrap flex flex-wrap justify-between gap-4"><span>© {new Date().getFullYear()} Mahukaa</span><nav className="flex flex-wrap gap-5" aria-label="Footer"><Link href="/brands">For brands</Link><Link href="/docs">Developers</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav></div></footer>
);
