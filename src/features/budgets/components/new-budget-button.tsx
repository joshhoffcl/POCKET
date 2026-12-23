"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import type { SpaceSummary } from "@/features/spaces/types";
import type { Category } from "@/features/transactions/types";
import { BudgetForm } from "./budget-form";

/** Without categories it renders as it will look, but disabled, for use as a loading state. */
export function NewBudgetButton({
  categories,
  space,
}: {
  categories?: Category[];
  space?: Pick<SpaceSummary, "id" | "currency">;
}) {
  const dialog = useDialog("new");
  return (
    <>
      <Button className="h-11 px-4" disabled={!categories} onClick={() => dialog.show("new")}>
        <Plus aria-hidden="true" />
        New budget
      </Button>
      {categories && (
        <Dialog open={dialog.open} onOpenChange={dialog.setOpen} title="New budget">
          <BudgetForm key={dialog.key} categories={categories} space={space} onClose={dialog.close} />
        </Dialog>
      )}
    </>
  );
}
