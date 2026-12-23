"use client";

import { ImagePlus, LoaderCircle, ScanText } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type DragEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { shrinkToJpeg } from "@/lib/image";
import { cn } from "@/lib/utils";
import { readReceipt, uploadReceipt } from "../actions";

const steps = { upload: "Uploading the photo…", read: "Reading the receipt…", open: "Opening the form…" };

/** Takes a photo as far as the form where its owner checks it. */
export function ReceiptScanner({ canRead, isAiSetUp }: { canRead: boolean; isAiSetUp: boolean }) {
  const router = useRouter();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{ id: string; file: File; url: string } | null>(null);
  const [step, setStep] = useState<keyof typeof steps | null>(null);
  const [isOver, setIsOver] = useState(false);
  const [problem, setProblem] = useState<string>();
  const url = photo?.url;

  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  // Next keeps this page in memory after leaving it. Coming back starts with an empty scanner.
  useLayoutEffect(
    () => () => {
      setPhoto(null);
      setStep(null);
      setProblem(undefined);
    },
    [],
  );

  async function choose(chosen: File | undefined) {
    if (!chosen) return;
    try {
      const file = new File([await shrinkToJpeg(chosen)], "receipt.jpg", { type: "image/jpeg" });
      setPhoto({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) });
      setProblem(undefined);
    } catch {
      setPhoto(null);
      setProblem("That file isn’t a photo POCKET can use. Try a JPG or PNG.");
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setIsOver(false);
    if (!step) void choose(event.dataTransfer.files[0]);
  }

  async function save(photo: { id: string; file: File }, read: boolean) {
    setStep("upload");
    setProblem(undefined);
    try {
      const formData = new FormData();
      formData.set("id", photo.id);
      formData.set("photo", photo.file);
      const uploaded = await uploadReceipt(formData);
      if (uploaded.status === "error") {
        setStep(null);
        setProblem(uploaded.message);
        return;
      }
      if (read) {
        setStep("read");
        const result = await readReceipt(photo.id);
        if (result.status === "error") toast.error(result.message);
      }
      setStep("open");
      router.push(`/transactions/receipts/${photo.id}`);
    } catch {
      setStep(null);
      setProblem("POCKET can’t be reached. Check your connection, then try again.");
    }
  }

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label="Choose a photo of a receipt"
        tabIndex={-1}
        className="sr-only"
        onChange={(event) => {
          void choose(event.target.files?.[0]);
          // So the same photo can be chosen again.
          event.target.value = "";
        }}
      />
      {photo ? (
        <div className="flex flex-col gap-5 sm:flex-row">
          <Image
            src={photo.url}
            alt="Preview of the receipt"
            width={600}
            height={800}
            unoptimized
            className="max-h-80 w-auto max-w-full self-start rounded-lg border object-contain"
          />
          <div className="min-w-0 flex-1 space-y-4">
            <p className="text-sm text-muted-foreground">
              {canRead
                ? "Check that the shop, date and total are readable. The photo goes to Google’s Gemini when you press Read receipt. You check everything before it is saved."
                : "The photo is stored privately with your records. You fill in the details next."}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              {canRead && (
                <Button className="h-11 px-5" disabled={step !== null} onClick={() => void save(photo, true)}>
                  <ScanText aria-hidden="true" />
                  Read receipt
                </Button>
              )}
              <Button
                variant={canRead ? "outline" : "default"}
                className="h-11 px-5"
                disabled={step !== null}
                onClick={() => void save(photo, false)}
              >
                Fill it in myself
              </Button>
              <Button
                variant="ghost"
                className="h-11 px-4"
                disabled={step !== null}
                onClick={() => inputRef.current?.click()}
              >
                Choose another photo
              </Button>
            </div>
            <p role="status" className="flex items-center gap-2.5 text-sm font-medium empty:hidden">
              {step && (
                <>
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  {steps[step]}
                </>
              )}
            </p>
          </div>
        </div>
      ) : (
        <button
          type="button"
          aria-describedby={`${id}-hint`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setIsOver(true);
          }}
          onDragLeave={() => setIsOver(false)}
          onDrop={drop}
          className={cn(
            "flex min-h-40 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-input px-4 text-sm font-medium transition-colors hover:bg-muted",
            isOver && "border-solid border-ring bg-muted",
          )}
        >
          <ImagePlus aria-hidden="true" className="size-6 text-muted-foreground" />
          Take or choose a photo
          <span id={`${id}-hint`} className="font-normal text-muted-foreground">
            JPG or PNG, one receipt at a time
          </span>
        </button>
      )}
      <FormMessage status="error">{problem}</FormMessage>
      {!canRead && (
        <p className="text-sm text-muted-foreground">
          {isAiSetUp ? (
            <>
              POCKET can also read the receipt for you.{" "}
              <Link href="/settings#ai" className="font-medium text-primary underline underline-offset-4">
                Turn that on in Settings
              </Link>
              .
            </>
          ) : (
            "Reading receipts automatically isn’t set up on this server yet, so you fill in the details yourself."
          )}
        </p>
      )}
    </div>
  );
}
