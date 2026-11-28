import Link from "next/link";
import samples from "@/public/samples/samples.json";
import { Badge, SentinelMark } from "./ui";

const navClass = "flex h-[34px] items-center gap-2.5 rounded-md px-2.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground";
const DOT: Record<string, string> = { VALID: "bg-ok", INVALID: "bg-danger" };
const sampleHref = (file: string) => `/?sample=${encodeURIComponent(file)}`;

/** Same layout as the desktop AppShell: 220px sidebar, scrolling content column. */
export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full bg-background">
      <aside className="sticky top-0 hidden h-screen w-[220px] min-w-[220px] flex-col border-r bg-sidebar md:flex">
        <div className="px-4 pb-2 pt-8">
          <Link href="/" className="flex items-center gap-2 rounded-sm px-1 text-strong" aria-label="Passport Viewer home">
            <SentinelMark className="size-6 text-primary" />
            <span className="text-[15px] font-semibold tracking-[-0.01em]">Sentinel</span>
          </Link>
        </div>
        <nav className="flex-1 space-y-4 overflow-y-auto px-4 pt-4" aria-label="Primary">
          <div>
            <p className="mb-1 px-2.5 text-[11px] font-medium uppercase tracking-wide text-subtle">Passports</p>
            <Link href="/" className={navClass}>
              <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                <path d="M12 3 4 6v6c0 4.5 3.2 8 8 9 4.8-1 8-4.5 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" />
              </svg>
              Verify a Passport
            </Link>
          </div>
          <div>
            <p className="mb-1 px-2.5 text-[11px] font-medium uppercase tracking-wide text-subtle">Samples</p>
            <ul className="space-y-0.5">
              {samples.samples.map((s) => (
                <li key={s.file}>
                  <Link href={sampleHref(s.file)} className="flex h-7 items-center gap-2 rounded-md px-2.5 text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground">
                    <span className={`size-1.5 shrink-0 rounded-full ${DOT[s.expected] ?? "bg-warn"}`} aria-hidden />
                    <span className="min-w-0 truncate">{s.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-1 px-2.5 text-[11px] font-medium uppercase tracking-wide text-subtle">Project</p>
            <a href="https://github.com/krishbansalofficial/Sentinel" className={navClass}>Source on GitHub</a>
            <a href="https://github.com/krishbansalofficial/Sentinel/tree/master/web#how-verification-works" className={navClass}>How verification works</a>
          </div>
        </nav>
        <div className="border-t p-4">
          <div className="flex flex-col gap-1.5 p-1">
            <span className="self-start"><Badge tone="good">Verifies in browser</Badge></span>
            <span className="px-0.5 text-xs text-muted-foreground">Web Crypto · ES256 · no upload</span>
          </div>
        </div>
      </aside>

      <main id="main" className="min-w-0 flex-1">
        {/* Small screens: a compact top bar replaces the sidebar, as in the desktop app's browser mode. */}
        <nav className="flex items-center gap-2 overflow-x-auto border-b bg-sidebar px-3 py-2 md:hidden" aria-label="Primary">
          <Link href="/" className="flex shrink-0 items-center gap-1.5 px-1 text-sm font-semibold text-strong">
            <SentinelMark className="size-5 text-primary" /> Sentinel
          </Link>
          {samples.samples.map((s) => (
            <Link key={s.file} href={sampleHref(s.file)} className="shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent">
              {s.title}
            </Link>
          ))}
        </nav>
        <div className="mx-auto w-full max-w-[1040px] space-y-6 px-6 pb-12 pt-10 md:px-8">{children}</div>
      </main>
    </div>
  );
}
