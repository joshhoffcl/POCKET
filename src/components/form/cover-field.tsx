"use client";

import { ImagePlus, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { toJpeg } from "@/lib/image";
import { FieldNotes } from "./field";

const WIDTH = 1200;
const HEIGHT = 400;

/** Swaps the chosen file for a cropped JPEG in the same input, so the form sends only the small one. */
export function CoverField({ currentUrl }: { currentUrl: string | null }) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [isRemoved, setIsRemoved] = useState(false);
  const [error, setError] = useState<string>();
  const shown = preview ?? (isRemoved ? null : currentUrl);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const cover = new File([await toJpeg(file, WIDTH, HEIGHT)], "cover.jpg", { type: "image/jpeg" });
      const transfer = new DataTransfer();
      transfer.items.add(cover);
      input.files = transfer.files;
      setPreview(URL.createObjectURL(cover));
      setIsRemoved(false);
      setError(undefined);
    } catch {
      input.value = "";
      setPreview(null);
      setError("That file isn’t an image we can use. Try a JPG or PNG.");
    }
  }

  function remove() {
    if (inputRef.current) inputRef.current.value = "";
    setPreview(null);
    setIsRemoved(true);
    setError(undefined);
  }

  return (
    <div className="space-y-2">
      <p className="text-sm leading-none font-medium">
        Cover image <span className="font-normal text-muted-foreground">(optional)</span>
      </p>
      {shown && (
        <Image
          src={shown}
          alt="Cover preview"
          width={WIDTH}
          height={HEIGHT}
          unoptimized
          className="aspect-3/1 w-full rounded-lg object-cover"
        />
      )}
      <input
        ref={inputRef}
        type="file"
        name="cover"
        accept="image/*"
        aria-label="Choose a cover image"
        tabIndex={-1}
        className="sr-only"
        onChange={(event) => void choose(event.currentTarget)}
      />
      {isRemoved && currentUrl && <input type="hidden" name="removeCover" value="1" />}
      <div className="flex gap-2">
        <Button
          variant="outline"
          aria-describedby={error && `${id}-error`}
          onClick={() => inputRef.current?.click()}
          className="h-11 px-4"
        >
          <ImagePlus aria-hidden="true" />
          {shown ? "Change image" : "Add image"}
        </Button>
        {shown && (
          <Button variant="ghost" onClick={remove} className="h-11 px-4">
            <X aria-hidden="true" />
            Remove
          </Button>
        )}
      </div>
      <FieldNotes id={id} error={error} />
    </div>
  );
}
