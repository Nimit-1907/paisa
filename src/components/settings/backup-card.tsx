"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import { Download, Upload } from "@/components/icons";
import { toast } from "@/lib/toast";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ProgressButton, useWork } from "@/components/shared/progress-button";
import { Section } from "@/components/shared/section";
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
  const [work, run] = useWork();
  const [restoring, setRestoring] = React.useState(false);
  const [pending, setPending] = React.useState<{
    text: string;
    backup: BackupFile;
  } | null>(null);

  async function backup(): Promise<boolean> {
    try {
      const response = await fetch("/api/backup");
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        toast.error(body?.error ?? "Could not build the backup.");
        return false;
      }
      const name = fileNameOf(response, "paisa-backup.json");
      saveBlob(await response.blob(), name);
      return true;
    } catch (thrown) {
      console.error("[backup]", thrown);
      toast.error("Could not download the backup. Check your connection.");
      return false;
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
    setRestoring(true);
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
      setRestoring(false);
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
    <Section title="Backup">
      <Card className="space-y-3 p-4">
        <p className="text-text-secondary text-sm">
          Everything in Paisa as one file: records, accounts, budgets, recurring
          rules, investments and the rest. Restoring one adds only what is
          missing here and changes nothing that is.
        </p>
        {/* Side by side from sm only: flex-1 in a column makes the height's
            basis 0, which squashed both under the 44px floor. */}
        <div className="flex flex-col gap-2 sm:flex-row">
          <ProgressButton
            size="touch"
            className="sm:flex-1"
            state={work}
            icon={<Download className="size-4" aria-hidden="true" />}
            label="Download backup"
            working="Downloading"
            done="Downloaded"
            onClick={() => void run(backup)}
          />
          <Button
            size="touch"
            variant="secondary"
            className="sm:flex-1"
            disabled={work === "working" || restoring}
            onClick={() => input.current?.click()}
          >
            <Upload className="size-4" aria-hidden="true" />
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
          if (!open && !restoring) setPending(null);
        }}
        title="Restore this backup?"
        description={`Taken ${taken}${holds ? `, with ${holds}` : ""}. Whatever is missing here is added. Nothing already here is changed or removed.`}
        confirmLabel="Restore"
        tone="default"
        working="Restoring"
        pending={restoring}
        onConfirm={() => void restore()}
      />
    </Section>
  );
}
