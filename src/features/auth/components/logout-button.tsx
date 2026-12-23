"use client";

import { LogOut } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" disabled={pending} className="h-11 w-full px-5 sm:w-auto">
      <LogOut aria-hidden="true" />
      {pending ? "Logging out…" : "Log out"}
    </Button>
  );
}
