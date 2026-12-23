"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CoverField } from "@/components/form/cover-field";
import { DialogForm } from "@/components/form/dialog-form";
import { SelectField } from "@/components/form/select-field";
import { TextAreaField } from "@/components/form/text-area-field";
import { TextField } from "@/components/form/text-field";
import { currencies } from "@/lib/money";
import { createSpace, updateSpace } from "../actions";
import { spaceTypes } from "../schemas";
import type { SpaceWithCover } from "../types";

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

/** Creates a space and opens it, or edits the one passed in. */
export function SpaceForm({ space, onClose }: { space?: SpaceWithCover; onClose: () => void }) {
  const router = useRouter();
  const [id] = useState(() => space?.id ?? crypto.randomUUID());
  return (
    <DialogForm
      action={space ? updateSpace : createSpace}
      submitLabel={space ? "Save settings" : "Create space"}
      pendingLabel="Saving…"
      onClose={onClose}
      onSaved={() => {
        if (!space) router.push(`/spaces/${id}`);
      }}
    >
      <input type="hidden" name="id" value={id} />
      <TextField name="name" label="Name" defaultValue={space?.name} maxLength={80} autoComplete="off" />
      <SelectField name="type" label="Type" options={options(spaceTypes)} defaultValue={space?.type ?? "family"} />
      {!space && (
        <SelectField
          name="currency"
          label="Currency"
          hint="Everything in the space is recorded in it. It can’t change later."
          options={options(currencies)}
          defaultValue="PHP"
        />
      )}
      <TextAreaField name="description" label="Description" optional maxLength={500} defaultValue={space?.description} />
      <CoverField currentUrl={space?.coverUrl ?? null} />
    </DialogForm>
  );
}
