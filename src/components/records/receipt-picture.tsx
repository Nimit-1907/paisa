"use client";

import * as React from "react";

import { X } from "@/components/icons";
import { FullScreenSheet } from "@/components/shared/full-screen-sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The picture as something an <img> can show, let go of when it is done. */
function usePictureUrl(picture: Blob): string | null {
  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    const next = URL.createObjectURL(picture);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [picture]);
  return url;
}

/** A shared receipt, shown from memory: it is never uploaded or kept. */
export function ReceiptPicture({
  picture,
  alt,
  className,
}: {
  picture: Blob;
  alt: string;
  className?: string;
}) {
  const url = usePictureUrl(picture);
  if (!url) return <span className={cn("bg-surface-muted", className)} />;
  // next/image fetches through the server, which must never see this one.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={className} />;
}

/** The receipt in Add Record's header, to hold the amount up against. */
export function ReceiptButton({ picture }: { picture: Blob }) {
  const [open, setOpen] = React.useState(false);

  return (
    <>
      <button
        type="button"
        aria-label="See the receipt"
        onClick={() => setOpen(true)}
        className="pressable rounded-control size-11 shrink-0 overflow-hidden border"
      >
        <ReceiptPicture
          picture={picture}
          alt=""
          className="size-full object-cover object-top"
        />
      </button>
      <FullScreenSheet open={open} onOpenChange={setOpen} title="Your receipt">
        <header className="flex min-h-[52px] shrink-0 items-center gap-2 px-2">
          <Button
            variant="ghost"
            size="icon-touch"
            aria-label="Close receipt"
            onClick={() => setOpen(false)}
          >
            <X className="size-6" aria-hidden="true" />
          </Button>
          <p className="text-lg font-extrabold">Your receipt</p>
        </header>
        <div className="min-h-0 flex-1 px-4 pb-2">
          <ReceiptPicture
            picture={picture}
            alt="Your receipt"
            className="size-full object-contain"
          />
        </div>
      </FullScreenSheet>
    </>
  );
}
