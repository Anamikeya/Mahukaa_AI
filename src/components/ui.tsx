"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";

export function Dialog({ open, onClose, label, className = "", children }: { open: boolean; onClose: () => void; label: string; className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (open && !d?.open) d?.showModal(); if (!open && d?.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className={`m-auto max-h-[92dvh] w-[min(28rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-white p-6 text-ink shadow-2xl ${className}`}>
      {open && <>
        <button onClick={onClose} aria-label="Close" className="float-right -mr-2 -mt-2 grid h-11 w-11 place-items-center rounded-full text-2xl leading-none hover:bg-wash">×</button>
        {children}
      </>}
    </dialog>
  );
}
export const Alert = ({ children }: { children: React.ReactNode }) => children ? <p role="alert" className="rounded-lg bg-[#fdeceb] px-3 py-2 text-[#8c1410]">{children}</p> : null;
export const Logo = ({ light }: { light?: boolean }) => <Link href="/" className={`display whitespace-nowrap text-xl tracking-wide ${light ? "text-white" : "text-brand"}`}>Mahukaa AI</Link>;
