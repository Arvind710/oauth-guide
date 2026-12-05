import { StartForm } from "@/components/run/start-form";
import { Badge } from "@/components/ui/badge";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6 py-24">
      <Badge variant="secondary" className="w-fit">
        In development
      </Badge>
      <h1 className="text-3xl font-semibold tracking-tight">oauth-path</h1>
      <p className="text-lg text-muted-foreground">
        Know the path to an approved OAuth app before you build: whether review applies, how long it takes, what it
        costs and what blocks it, with evidence for every claim.
      </p>
      <StartForm />
    </main>
  );
}
