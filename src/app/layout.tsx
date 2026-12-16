import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI NOVATIVE | THINK • CREATE • DECODE • INNOVATE",
  description:
    "AI NOVATIVE — Futuristic Technical Fest featuring MemeGen, AI VideoVerse, AI Brainstorm, and the ORBIT AI vs NEXUS Escape Riddle Adventure.",
};

const THEME_INIT_SCRIPT = `
try {
  var t = localStorage.getItem('ai_arena_theme');
  var mode = (t === 'light' || t === 'dark') ? t : 'dark';
  document.documentElement.setAttribute('data-theme', mode);
  document.documentElement.classList.remove('dark', 'light');
  document.documentElement.classList.add(mode);
} catch (e) {}
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-[#030712] text-slate-100 antialiased selection:bg-purple-600/40 selection:text-white transition-colors duration-200">
        {children}
      </body>
    </html>
  );
}
