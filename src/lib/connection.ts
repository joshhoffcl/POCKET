import { toast } from "sonner";
import type { FormAction, FormState } from "./form-state";

/** How `fetch` fails when no answer came back, in Chrome, Firefox and Safari. */
export const isConnectionLoss = (error: unknown) =>
  error instanceof TypeError && /fetch|network|load failed/i.test(error.message);

/** It may have arrived all the same. Sending it again is safe, because the browser picks each new row's id. */
export const connectionLost = "You’re not connected. Try again once you’re online. Nothing is saved twice.";

/** Shows a lost connection in the form, with everything typed still there. */
export const withConnection =
  (action: FormAction): FormAction =>
  async (previous, formData) => {
    try {
      return await action(previous, formData);
    } catch (error) {
      if (!isConnectionLoss(error)) throw error;
      return { status: "error", message: connectionLost };
    }
  };

/** For a button without a form: says how it went. */
export async function announce(action: Promise<FormState>) {
  try {
    const { status, message } = await action;
    if (status === "error") toast.error(message);
    else toast.success(message);
  } catch (error) {
    if (!isConnectionLoss(error)) throw error;
    toast.error(connectionLost);
  }
}
