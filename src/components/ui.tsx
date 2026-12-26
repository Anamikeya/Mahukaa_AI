"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";

export function Dialog({ open, onClose, label, className = "", children }: { open: boolean; onClose: () => void; label: string; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (open && !d?.open) d?.showModal(); if (!open && d?.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className={`m-auto max-h-[92dvh] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto rounded-[2rem] bg-white p-6 text-ink shadow-2xl [&_h1]:pr-9 [&_h2]:pr-9 ${className}`}>
      {open && <>
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full text-2xl leading-none hover:bg-wash">×</button>
        {children}
      </>}
    </dialog>
  );
}
export const Alert = ({ children }: { children: React.ReactNode }) => children ? <p role="alert" className="rounded-lg bg-[#fdeceb] px-3 py-2 text-[#8c1410]">{children}</p> : null;
/** The icon files come from the design, drawn upside down there, and take the colour of the text around them. */
export const Icon = ({ name, size = 24, className = "" }: { name: string; size?: number; className?: string }) => <span aria-hidden className={`inline-block shrink-0 -scale-y-100 bg-current ${className}`} style={{ width: size, height: size, mask: `url(/icons/${name}.svg) center / contain no-repeat`, WebkitMask: `url(/icons/${name}.svg) center / contain no-repeat` }} />;
export const Logo = ({ light }: { light?: boolean }) => <Link href="/" className={`display whitespace-nowrap text-xl font-semibold ${light ? "text-white" : "text-brand"}`}>Mahukaa AI</Link>;
