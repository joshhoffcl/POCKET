"use client";

import { LoaderCircle } from "lucide-react";
import Image from "next/image";
import { startTransition, useActionState, useRef, useState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { withConnection } from "@/lib/connection";
import { toJpeg } from "@/lib/image";
import { updatePhoto } from "../actions";
import { initials } from "../photo";

const SIZE = 320;
const upload = withConnection(updatePhoto);

export function PhotoForm({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  const [state, send, isPending] = useActionState(upload, {});
  const [isUnreadable, setIsUnreadable] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function choose(file: File | undefined) {
    if (!file) return;
    try {
      const formData = new FormData();
      formData.set("photo", await toJpeg(file, SIZE, SIZE), "avatar.jpg");
      setIsUnreadable(false);
      startTransition(() => send(formData));
    } catch {
      setIsUnreadable(true);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        {photoUrl ? (
          <Image
            src={photoUrl}
            alt="Your photo"
            width={72}
            height={72}
            unoptimized
            className="size-18 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="grid size-18 place-items-center rounded-full bg-accent text-xl font-semibold"
          >
            {initials(name)}
          </span>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          aria-label="Choose a photo"
          tabIndex={-1}
          className="sr-only"
          onChange={(event) => {
            void choose(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <Button variant="outline" disabled={isPending} onClick={() => inputRef.current?.click()} className="h-11 px-5">
          {isPending && <LoaderCircle aria-hidden="true" className="animate-spin" />}
          {isPending ? "Uploading…" : photoUrl ? "Change photo" : "Add photo"}
        </Button>
      </div>
      <FormMessage status={isUnreadable ? "error" : state.status}>
        {isUnreadable ? "That file isn’t a photo we can use. Try a JPG or PNG." : state.message}
      </FormMessage>
    </div>
  );
}
