"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Download, Loader2, Upload } from "@/components/icons";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { SectionHeader } from "@/components/shared/section-header";
import { Card } from "@/components/shared/surface";
import { Button } from "@/components/ui/button";
import {
  type BackupFile,
  MAX_BACKUP_BYTES,
  countsOf,
  describeAdded,
  describeCounts,
  readBackup,
} from "@/lib/backup";
import { dateFormat } from "@/lib/date-format";
import { fileNameOf, saveBlob } from "@/lib/download";

/**
 * Backup and restore.
 *
 * A backup is everything, as one file. A restore adds what that file has
 * and this account does not, after saying what is in it: it never changes
 * or removes anything already here, so restoring twice is harmless.
 */
export function BackupCard() {
  const router = useRouter();
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState<"backup" | "restore" | null>(null);
  const [pending, setPending] = React.useState<{
    text: string;
    backup: BackupFile;
  } | null>(null);

  async function backup() {
    setBusy("backup");
    try {
      const response = await fetch("/api/backup");
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        toast.error(body?.error ?? "Could not build the backup.");
        return;
      }
      const name = fileNameOf(response, "paisa-backup.json");
      saveBlob(await response.blob(), name);
      toast.success(`${name} downloaded`);
    } catch (thrown) {
      console.error("[backup]", thrown);
      toast.error("Could not download the backup. Check your connection.");
    } finally {
      setBusy(null);
    }
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      toast.error("That file is too big to restore.");
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch (thrown) {
      // Moved since it was chosen, or a cloud file that would not open.
      console.error("[restore]", thrown);
      toast.error("Could not read that file.");
      return;
    }
    const read = readBackup(text);
    if (!read.ok) {
      toast.error(read.error);
      return;
    }
    setPending({ text, backup: read.backup });
  }

  async function restore() {
    if (!pending) return;
    setBusy("restore");
    try {
      const response = await fetch("/api/backup/restore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: pending.text,
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        added?: Record<string, number>;
      } | null;
      if (!response.ok || !body?.added) {
        toast.error(body?.error ?? "Could not restore that backup.");
        return;
      }
      const added = describeAdded(body.added);
      toast.success(
        added
          ? `Restored ${added}.`
          : "Nothing was missing: everything in that backup is already here.",
      );
      setPending(null);
      router.refresh();
    } catch (thrown) {
      console.error("[restore]", thrown);
      toast.error("Could not restore. Check your connection.");
    } finally {
      setBusy(null);
    }
  }

  const holds = pending ? describeCounts(countsOf(pending.backup)) : "";
  const taken = pending
    ? dateFormat({
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(pending.backup.exported_at))
    : "";

  return (
    <section aria-label="Backup" className="space-y-1.5">
      <SectionHeader className="px-1" title="Backup" />
      <Card className="space-y-3 p-4">
        <p className="text-text-secondary text-sm">
          Everything in Paisa as one file: records, accounts, budgets, recurring
          rules, investments and the rest. Restoring one adds only what is
          missing here and changes nothing that is.
        </p>
        {/* Side by side from sm only: flex-1 in a column makes the height's
            basis 0, which squashed both under the 44px floor. */}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            size="touch"
            className="sm:flex-1"
            disabled={busy !== null}
            onClick={() => void backup()}
          >
            {busy === "backup" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="size-4" aria-hidden="true" />
            )}
            Download backup
          </Button>
          <Button
            size="touch"
            variant="outline"
            className="sm:flex-1"
            disabled={busy !== null}
            onClick={() => input.current?.click()}
          >
            {busy === "restore" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="size-4" aria-hidden="true" />
            )}
            Restore from a backup
          </Button>
          <input
            ref={input}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Backup file"
            onChange={(event) => {
              void choose(event.target.files?.[0]);
              // The same file chosen again still fires a change.
              event.target.value = "";
            }}
          />
        </div>
      </Card>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && busy !== "restore") setPending(null);
        }}
        title="Restore this backup?"
        description={`Taken ${taken}${holds ? `, with ${holds}` : ""}. Whatever is missing here is added. Nothing already here is changed or removed.`}
        confirmLabel="Restore"
        tone="default"
        pending={busy === "restore"}
        onConfirm={() => void restore()}
      />
    </section>
  );
}
