import type { ChatMessage } from "@/lib/copilot/loop";
import type { PitfallHit } from "./help";

/** The parts of a saved chat item the model's history needs. */
export interface ChatItem {
  kind: string;
  text?: string;
  hits?: Pick<PitfallHit, "n" | "what" | "fix">[];
}

/**
 * The chat the copilot sees, from the panel's items: the developer's messages,
 * the answers, what was done on the page and the known problems matched for
 * free (so "Not it?" doesn't repeat them). Neighbours with the same role are
 * merged; it starts and ends with the developer, as the API requires; at most
 * 12 messages. `note` is added to the developer's last message.
 */
export function chatHistory(items: readonly ChatItem[], note?: string): ChatMessage[] {
  const all = items
    .flatMap((i): ChatMessage[] => {
      if (i.kind === "user" && i.text) return [{ role: "user", text: i.text }];
      if ((i.kind === "answer" || i.kind === "did") && i.text) return [{ role: "assistant", text: i.text }];
      if (i.kind === "hits" && i.hits)
        return [
          {
            role: "assistant",
            text: `Known problems that may match: ${i.hits
              .slice(0, 3)
              .map((h) => `step ${h.n}: ${h.what} Fix: ${h.fix}`)
              .join(" | ")}`,
          },
        ];
      return [];
    })
    .reduce<ChatMessage[]>((acc, m) => {
      const last = acc.at(-1);
      if (last?.role === m.role) last.text = `${last.text}\n${m.text}`;
      else acc.push({ ...m });
      return acc;
    }, []);
  while (all.length && all.at(-1)!.role === "assistant") all.pop();
  if (note && all.length) all[all.length - 1] = { ...all.at(-1)!, text: `${all.at(-1)!.text}\n${note}` };
  const recent = all.slice(-12);
  return recent[0]?.role === "assistant" ? recent.slice(1) : recent;
}
