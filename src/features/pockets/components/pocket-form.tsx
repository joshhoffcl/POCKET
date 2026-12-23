"use client";

import { useState } from "react";
import { ChoiceField } from "@/components/form/choice-field";
import { DialogForm } from "@/components/form/dialog-form";
import { MoneyField } from "@/components/form/money-field";
import { TextAreaField } from "@/components/form/text-area-field";
import { TextField } from "@/components/form/text-field";
import { iconChoices } from "@/components/item-icon";
import { toPesoInput } from "@/lib/money";
import { cn } from "@/lib/utils";
import { createPocket, updatePocket } from "../actions";
import { type PocketShade, pocketShades } from "../schemas";
import type { PocketSummary } from "../types";
import { shadeClasses } from "./pocket-icon";

const shadeChoices = Object.entries(pocketShades).map(([value, label]) => ({
  value,
  label,
  visual: <span className={cn("size-7 rounded-full", shadeClasses[value as PocketShade])} />,
}));

/** Creates a pocket, or edits the one passed in. */
export function PocketForm({ pocket, onClose }: { pocket?: PocketSummary; onClose: () => void }) {
  const [id] = useState(() => pocket?.id ?? crypto.randomUUID());
  return (
    <DialogForm
      action={pocket ? updatePocket : createPocket}
      submitLabel={pocket ? "Save changes" : "Create pocket"}
      pendingLabel="Saving…"
      onClose={onClose}
    >
      <input type="hidden" name="id" value={id} />
      <TextField
        name="name"
        label="Name"
        maxLength={80}
        autoComplete="off"
        placeholder="Groceries"
        defaultValue={pocket?.name}
      />
      {!pocket && (
        <MoneyField
          name="initialAmount"
          label="Starting amount"
          optional
          hint="Money you already have. It isn’t recorded as income."
        />
      )}
      <MoneyField
        name="targetAmount"
        label="Target"
        optional
        hint="How much you’d like to keep in it."
        defaultValue={pocket?.target_amount ? toPesoInput(pocket.target_amount) : undefined}
      />
      <ChoiceField
        name="overspending"
        label="When an expense is more than the balance"
        defaultValue={pocket?.allow_overspend ? "allow" : "refuse"}
        choices={[
          { value: "refuse", label: "Refuse it" },
          { value: "allow", label: "Go below zero" },
        ]}
      />
      <ChoiceField
        name="color"
        label="Shade"
        shape="swatches"
        choices={shadeChoices}
        defaultValue={pocket?.color ?? "black"}
      />
      <ChoiceField
        name="icon"
        label="Icon"
        shape="swatches"
        choices={iconChoices}
        defaultValue={pocket?.icon ?? "wallet"}
      />
      <TextAreaField
        name="description"
        label="Description"
        optional
        maxLength={500}
        defaultValue={pocket?.description}
      />
    </DialogForm>
  );
}
