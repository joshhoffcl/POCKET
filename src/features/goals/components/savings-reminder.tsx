"use client";

import { LoaderCircle } from "lucide-react";
import { useTransition } from "react";
import { DashboardSection } from "@/components/dashboard-section";
import { DialogForm } from "@/components/form/dialog-form";
import { MoneyField } from "@/components/form/money-field";
import { SelectField } from "@/components/form/select-field";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { announce } from "@/lib/connection";
import { formatDate, today } from "@/lib/dates";
import { formatPeso, toPesoInput } from "@/lib/money";
import { deleteSavingsReminder, saveSavingsReminder } from "../actions";
import type { SavingsReminder } from "../types";

const often = { day: "Every day", week: "Every week", month: "Every month" };

/** Reminds someone to add to a goal. It never records a deposit. */
export function SavingsReminderSection({ goalId, reminder }: { goalId: string; reminder: SavingsReminder | null }) {
  const dialog = useDialog("edit");
  const [isRemoving, startRemoving] = useTransition();
  const remove = () => startRemoving(() => announce(deleteSavingsReminder(goalId)));
  return (
    <DashboardSection title="Savings reminder">
      <p className="text-sm text-muted-foreground">
        {reminder ? (
          <>
            {often[reminder.unit]}
            {reminder.amount !== null && `, ${formatPeso(reminder.amount)}`}. The next one is on{" "}
            <span className="font-medium text-foreground">{formatDate(reminder.next_on)}</span>.
          </>
        ) : (
          "Get a notification when it’s time to add to this goal. Nothing is recorded by itself."
        )}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" className="h-11 px-4" onClick={() => dialog.show("edit")}>
          {reminder ? "Change reminder" : "Remind me to save"}
        </Button>
        {reminder && (
          <Button variant="ghost" className="h-11 px-4" disabled={isRemoving} onClick={remove}>
            {isRemoving && <LoaderCircle aria-hidden="true" className="animate-spin" />}
            Turn off
          </Button>
        )}
      </div>
      <Dialog open={dialog.open} onOpenChange={dialog.setOpen} title="Remind me to save">
        <DialogForm
          key={dialog.key}
          action={saveSavingsReminder}
          submitLabel="Save reminder"
          pendingLabel="Saving…"
          onClose={dialog.close}
        >
          <input type="hidden" name="goalId" value={goalId} />
          <SelectField
            name="unit"
            label="How often"
            defaultValue={reminder?.unit ?? "month"}
            options={Object.entries(often).map(([value, label]) => ({ value, label }))}
          />
          <TextField
            type="date"
            name="startsOn"
            label="Starting on"
            defaultValue={reminder?.starts_on ?? today()}
            hint="It comes back on the same day of the week or month."
          />
          <MoneyField
            name="amount"
            label="How much you mean to add"
            optional
            defaultValue={reminder?.amount ? toPesoInput(reminder.amount) : undefined}
            hint="Shown in the reminder."
          />
        </DialogForm>
      </Dialog>
    </DashboardSection>
  );
}
