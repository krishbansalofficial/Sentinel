import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sentinel Passport Viewer",
  description: "Verify a Sentinel Change Passport (.sentinel) in your browser and read what an AI coding agent did.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <main className="mx-auto max-w-4xl px-5 py-10">{children}</main>
        <footer className="mx-auto max-w-4xl px-5 pb-10 text-xs text-slate-500">
          Verification runs in your browser with Web Crypto. Part of{" "}
          <a className="underline hover:text-slate-300" href="https://github.com/krishbansalofficial/Sentinel">Sentinel</a>
          , a change assurance runtime for AI coding agents.
        </footer>
      </body>
    </html>
  );
}
