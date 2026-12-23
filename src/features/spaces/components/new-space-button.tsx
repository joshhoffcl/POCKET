"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { SpaceForm } from "./space-form";

export function NewSpaceButton() {
  const dialog = useDialog("new");
  return (
    <>
      <Button className="h-11 px-4" onClick={() => dialog.show("new")}>
        <Plus aria-hidden="true" />
        Create space
      </Button>
      <Dialog open={dialog.open} onOpenChange={dialog.setOpen} title="New Shared Space">
        <SpaceForm key={dialog.key} onClose={dialog.close} />
      </Dialog>
    </>
  );
}
