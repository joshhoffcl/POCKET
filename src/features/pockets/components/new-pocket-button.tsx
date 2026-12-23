"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, useDialog } from "@/components/ui/dialog";
import { PocketForm } from "./pocket-form";

export function NewPocketButton() {
  const dialog = useDialog("new");
  return (
    <>
      <Button className="h-11 px-4" onClick={() => dialog.show("new")}>
        <Plus aria-hidden="true" />
        New pocket
      </Button>
      <Dialog open={dialog.open} onOpenChange={dialog.setOpen} title="New pocket">
        <PocketForm key={dialog.key} onClose={dialog.close} />
      </Dialog>
    </>
  );
}
