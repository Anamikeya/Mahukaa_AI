import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? "http://localhost:3200"),
  title: { default: "Mahukaa AI: try on clothes with one photo", template: "%s | Mahukaa AI" },
  description: "Add one photo of yourself and see how clothes from different brands look on you, in your own wardrobe.",
};
export const viewport: Viewport = { themeColor: "#1d0709" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${inter.variable} ${playfair.variable}`}><body>{children}</body></html>;
}
