import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "SoundTwin — Find Your Audio Twin & Audio Cousins",
  description:
    "Upload your Wrapped Audio Twin screenshots to find your exact 1-of-1 music twin across the world — and instantly meet Audio Cousins who loop the same artists.",
  openGraph: {
    title: "SoundTwin — Find Your Audio Twin",
    description:
      "Find your exact Wrapped Audio Twin and swap tracks with Audio Cousins who share your exact taste.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`dark ${jakarta.variable} ${spaceGrotesk.variable}`}>
      <body className="min-h-screen bg-zinc-950 font-sans text-zinc-50 selection:bg-lime-400 selection:text-zinc-950">
        {children}
      </body>
    </html>
  );
}
