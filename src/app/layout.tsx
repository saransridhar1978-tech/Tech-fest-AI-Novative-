import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI ARENA | Think. Create. Innovate. Conquer.",
  description:
    "Futuristic AI Technical Fest Management Platform featuring AI Meme Creation, AI Movie Maker, AI Image Prompt Challenge, and AI Riddle Escape Room.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#030712] text-slate-100 antialiased selection:bg-purple-600/40 selection:text-white">
        {children}
      </body>
    </html>
  );
}
