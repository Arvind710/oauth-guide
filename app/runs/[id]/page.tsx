import { Suspense } from "react";
import { RunView } from "@/components/run/run-view";

export const metadata = { title: "Live run · oauth-guide", robots: { index: false } };

async function Run({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RunView runId={id} />;
}

export default function RunPage(props: PageProps<"/runs/[id]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-12">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading run…</p>}>
        <Run params={props.params} />
      </Suspense>
    </main>
  );
}
