import type { Metadata, Viewport } from "next";
import { Jost, Marcellus } from "next/font/google";
import "./globals.css";

const jost = Jost({ subsets: ["latin"], variable: "--font-jost" });
const marcellus = Marcellus({ subsets: ["latin"], weight: "400", variable: "--font-marcellus" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3200"),
  title: { default: "Mahukaa AI: try on clothes with one photo", template: "%s | Mahukaa AI" },
  description: "Add one photo of yourself and see how clothes from different brands look on you, in your own 3D wardrobe.",
};
export const viewport: Viewport = { themeColor: "#1d0709" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${jost.variable} ${marcellus.variable}`}><body>{children}</body></html>;
}
