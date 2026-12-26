/** The Try on pop-up for product pages. Safe in the browser: it uses your public key. */
export type WidgetOptions = {
  /** Public key, starts with mk_pk_. */
  key: string;
  baseUrl?: string;
  /** The shopper pressed "I want this" on a finished look. */
  onChoose?: (sku: string) => void;
  /** A look was finished. The image itself stays private to the shopper. */
  onResult?: (sku: string) => void;
};
export type Widget = { open: (sku: string) => void; close: () => void; destroy: () => void };

export function createTryOn({ key, baseUrl = "https://ai.mahukaa.com", onChoose, onResult }: WidgetOptions): Widget {
  if (!key?.startsWith("mk_pk_")) throw new Error("Mahukaa try-on needs your public key (it starts with mk_pk_).");
  const origin = new URL(baseUrl).origin;
  let dialog: HTMLDialogElement | null = null, frame: HTMLIFrameElement | null = null, ready = false, sku = "", overflow = "";
  const show = () => { if (ready) frame?.contentWindow?.postMessage({ type: "mahukaa:open", sku }, origin); };
  const close = () => dialog?.close();
  const onMessage = (e: MessageEvent) => {
    if (e.origin !== origin || e.source !== frame?.contentWindow) return;
    if (e.data?.type === "mahukaa:ready") { ready = true; show(); }
    else if (e.data?.type === "mahukaa:close") close();
    else if (e.data?.type === "mahukaa:result") onResult?.(sku);
    else if (e.data?.type === "mahukaa:choose") { close(); onChoose?.(sku); }
  };
  function build() {
    dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", "Virtual try-on");
    const wide = matchMedia("(min-width: 640px)").matches;
    dialog.style.cssText = `padding:0;border:0;margin:auto;background:#fff;overflow:hidden;width:${wide ? "min(440px,94vw)" : "100vw"};height:${wide ? "min(780px,94vh)" : "100dvh"};max-width:none;max-height:none;border-radius:${wide ? "20px" : "0"};box-shadow:0 30px 80px rgba(0,0,0,.35)`;
    frame = document.createElement("iframe");
    // Kept in the page between products, so the shopper only adds their photo once.
    frame.src = `${origin}/embed?key=${encodeURIComponent(key)}`;
    frame.title = "Virtual try-on";
    frame.allow = "camera; web-share";
    frame.style.cssText = "width:100%;height:100%;border:0;display:block";
    dialog.append(frame);
    dialog.addEventListener("click", (e) => { if (e.target === dialog) close(); });
    dialog.addEventListener("close", () => { document.documentElement.style.overflow = overflow; });
    document.body.append(dialog);
    addEventListener("message", onMessage);
  }
  return {
    open(next) {
      sku = next;
      if (!dialog) build();
      if (!dialog!.open) { overflow = document.documentElement.style.overflow; document.documentElement.style.overflow = "hidden"; dialog!.showModal(); }
      show();
    },
    close,
    destroy() { removeEventListener("message", onMessage); close(); dialog?.remove(); dialog = frame = null; ready = false; },
  };
}
