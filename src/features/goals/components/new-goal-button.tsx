"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import type { SpaceSummary } from "@/features/spaces/types";
import { GoalForm } from "./goal-form";

export function NewGoalButton({ space }: { space?: Pick<SpaceSummary, "id" | "currency"> }) {
  const dialog = useDialog("new");
  return (
    <>
      <Button className="h-11 px-4" onClick={() => dialog.show("new")}>
        <Plus aria-hidden="true" />
        New goal
      </Button>
      <Dialog open={dialog.open} onOpenChange={dialog.setOpen} title="New savings goal">
        <GoalForm key={dialog.key} space={space} onClose={dialog.close} />
      </Dialog>
    </>
  );
}
