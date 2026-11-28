import { Viewer } from "@/components/Viewer";

export default function Home() {
  return (
    <>
      <header className="mb-8">
        <h1 className="text-2xl font-semibold text-slate-50">Sentinel Passport Viewer</h1>
        <p className="mt-2 text-slate-400">
          A Change Passport is a signed record of what an AI coding agent did to a repository: where it ran, what the
          hash-chained journal recorded, whether checks passed, whether tests executed the changed lines, and the
          policy decision. Drop one here to check its ES256 signature and read it.
        </p>
      </header>
      <Viewer />
    </>
  );
}
