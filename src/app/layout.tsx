import type { Metadata, Viewport } from "next";
import { Newsreader, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

// The optical size axis gives large headwords their finer display cut.
const newsreader = Newsreader({
  subsets: ["latin", "latin-ext"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-newsreader",
});

const schibsted = Schibsted_Grotesk({
  subsets: ["latin", "latin-ext"],
  variable: "--font-schibsted",
});

export const metadata: Metadata = {
  title: "Commonplace",
  description: "Your own dictionary of the words you meet",
  icons: { icon: "/icons/192", apple: "/icons/192" },
};

export const viewport: Viewport = { themeColor: "#f7f5f8" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${newsreader.variable} ${schibsted.variable}`}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
