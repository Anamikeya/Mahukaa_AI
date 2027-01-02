import Link from "next/link";
import { Logo } from "./ui";

export const SiteHeader = () => (
  <header className="bg-cream">
    <div className="wrap flex min-h-16 flex-wrap max-sm:!px-4 items-center justify-between gap-x-2 gap-y-1 py-2">
      <Logo />
      <nav className="flex items-center gap-2 sm:gap-5" aria-label="Main"><Link href="/brands" className="whitespace-nowrap hover:underline max-sm:hidden">For brands</Link><Link href="/docs" className="hover:underline max-md:hidden">Developers</Link><Link href="/dashboard" prefetch={false} className="btn btn-quiet max-sm:!px-1 max-sm:text-[.8rem] max-sm:!shadow-none">Brand login</Link><Link href="/tryon" className="btn max-sm:!px-3 max-sm:text-[.8rem]">Open wardrobe</Link></nav>
    </div>
  </header>
);
export const SiteFooter = () => (
  <footer className="mt-20 border-t border-line py-8 text-muted"><div className="wrap flex flex-wrap justify-between gap-4"><span>© {new Date().getFullYear()} Mahukaa</span><nav className="flex flex-wrap gap-5" aria-label="Footer"><Link href="/brands">For brands</Link><Link href="/dashboard" prefetch={false}>Brand login</Link><Link href="/docs">Developers</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav></div></footer>
);
