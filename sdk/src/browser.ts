import { createTryOn } from "./widget";

/**
 * <script src="https://ai.mahukaa.com/widget.js" data-key="mk_pk_..." defer></script>
 * <button data-mahukaa-tryon="YOUR-SKU">Try it on</button>
 * Buttons added later (quick view, infinite scroll) work too. "mahukaa:choose" and "mahukaa:result" events reach the document.
 */
const script = document.currentScript as HTMLScriptElement | null, key = script?.dataset.key;
if (!script || !key) console.error("[Mahukaa AI] Add data-key with your public key to the script tag.");
else {
  const emit = (name: string) => (sku: string) => void document.dispatchEvent(new CustomEvent(`mahukaa:${name}`, { detail: { sku } }));
  const widget = createTryOn({ key, baseUrl: new URL(script.src).origin, onChoose: emit("choose"), onResult: emit("result") });
  document.addEventListener("click", (e) => {
    const b = (e.target as Element | null)?.closest?.("[data-mahukaa-tryon]");
    const sku = b?.getAttribute("data-mahukaa-tryon");
    if (sku) { e.preventDefault(); widget.open(sku); }
  });
  (window as unknown as { MahukaaTryOn: typeof widget }).MahukaaTryOn = widget;
}
