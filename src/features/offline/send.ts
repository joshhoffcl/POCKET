import { sendDraft } from "./actions";
import { changeDraft, draftsKey, parseDrafts, readStored, removeDraft } from "./drafts";

/** Sends the drafts that wait, one by one. Only one tab at a time does this. */
export async function sendDrafts(owner: string): Promise<{ saved: number; isCutOff: boolean }> {
  return await navigator.locks.request("pocket-drafts", async () => {
    let saved = 0;
    for (const draft of parseDrafts(readStored(draftsKey(owner)))) {
      if (draft.problem !== null) continue;
      try {
        const sent = await sendDraft(owner, draft.values, draft.isAccepted);
        if (sent.state === "other-account") break;
        if (sent.state === "saved") {
          saved++;
          removeDraft(owner, draft);
        } else {
          changeDraft(owner, draft.id, { problem: sent.message, canAccept: sent.canAccept, isAccepted: false });
        }
      } catch {
        // No connection, or the session has ended. The drafts stay where they are.
        return { saved, isCutOff: true };
      }
    }
    return { saved, isCutOff: false };
  });
}
