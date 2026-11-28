import { Viewer } from "@/components/Viewer";
import { PageHeader } from "@/components/ui";

export default async function Home({ searchParams }: { searchParams: Promise<{ sample?: string }> }) {
  const { sample } = await searchParams;
  return (
    <>
      <PageHeader
        title="Verify a Passport"
        description="A Change Passport is a signed record of what an AI coding agent did to a repository: where it ran, what the hash-chained journal recorded, whether checks passed, whether tests executed the changed lines, and the policy decision. Open one to check its ES256 signature and read it."
      />
      <Viewer sample={sample} />
    </>
  );
}
