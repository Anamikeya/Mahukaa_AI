import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/Site";

export const metadata: Metadata = { title: "Privacy" };
export default function Page() {
  return (
    <><SiteHeader /><main className="wrap prose-page max-w-3xl py-12"><h1 className="mb-4 text-4xl">Privacy</h1>
      <p>Mahukaa AI uses photos of you to show how clothes look on you. This page says what happens to them.</p>
      <h2>In your wardrobe</h2><ul><li>Your photos, looks and measurements are kept until you delete them or your account.</li><li>Only you can see them. Brands see totals, such as how often a piece was tried on, and never your photos, looks or name.</li><li>Location and other hidden data is removed from photos when you add them.</li><li>Camera guidance runs on your own device. Nothing from the camera is sent to us until you choose to use a photo.</li></ul>
      <h2>In a Try on pop-up on another store</h2><ul><li>Your photo is used to make the look and is not stored.</li><li>The finished look is deleted after 7 days, or at once if you press Delete now.</li><li>We keep your network address with the look, to limit misuse. It is removed when the look is deleted.</li></ul>
      <h2>Who processes your photo</h2><p>We send your photo to Google’s Gemini service to check it, to make the image and to make any changes you ask for. We ask Google not to store these requests. We do not use your photos to train AI, and we do not sell your data.</p>
      <h2>The stylist and post writer</h2><p>What you type to the stylist, and the names of the clothes in a look when you ask for a post, are sent to Anthropic’s Claude service to write the reply. Your photos and pictures are never sent to it, and we do not keep your chats.</p>
      <h2>Sharing a look</h2><p>A look is private until you choose Share link. That makes a page anyone with the link can see, showing the picture and the clothes, but not your name. Choose Stop sharing and the page and its picture stop working at once.</p>
      <h2>Age</h2><p>You must be 18 or older, and may only add photos of yourself.</p>
      <h2>Your choices</h2><p>You can delete any photo or look in your wardrobe, and your whole account under Account. For anything else, write to info@mahukaa.com.</p>
    </main><SiteFooter /></>
  );
}
