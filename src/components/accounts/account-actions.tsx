"use client";

import * as React from "react";

import { useRouter } from "next/navigation";

import {
  Archive,
  ArchiveRestore,
  EllipsisVertical,
  Pencil,
  Scale,
  Trash2,
} from "@/components/icons";
import { toast } from "@/lib/toast";

import { deleteAccount, setAccountArchived } from "@/actions/accounts";
import type { AccountView } from "@/components/accounts/types";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import type { RowAction } from "@/components/shared/list-row";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { lazySheet } from "@/components/shared/lazy-sheet";

const AccountFormSheet = lazySheet(() =>
  import("@/components/accounts/account-form-sheet").then(
    (file) => file.AccountFormSheet,
  ),
);
const AdjustBalanceSheet = lazySheet(() =>
  import("@/components/accounts/adjust-balance-sheet").then(
    (file) => file.AdjustBalanceSheet,
  ),
);

type Dialog = "archive" | "delete" | "cannot-delete";

/**
 * Edit, Adjust balance, Archive and Delete for an account: one list of
 * actions and one set of dialogs, however many accounts are on screen.
 *
 *  - Archive hides, so it asks first. Restore only brings something back,
 *    so it does not.
 *  - Delete is always live. It confirms when the account is empty and
 *    explains when it is not, and the explanation has no Archive button in
 *    it: choosing Delete never ends in an archive.
 */
export function useAccountActions({
  onEdit,
  onDeleted,
}: {
  onEdit: (account: AccountView) => void;
  /** Where to go once the account no longer exists. */
  onDeleted?: () => void;
}) {
  const router = useRouter();
  // Kept after its dialog shuts, so the words do not change on the way out.
  const [account, setAccount] = React.useState<AccountView | null>(null);
  const [dialog, setDialog] = React.useState<Dialog | null>(null);
  const [working, setWorking] = React.useState(false);
  const [adjusting, setAdjusting] = React.useState(false);

  // Kept while the dialog animates closed, so its words do not change
  // under the user on the way out.
  const shown = React.useRef<Dialog>("archive");
  if (dialog) shown.current = dialog;

  function ask(about: AccountView, next: Dialog) {
    setAccount(about);
    setDialog(next);
  }

  async function setArchived(account: AccountView, archived: boolean) {
    setWorking(true);
    try {
      const result = await setAccountArchived({ id: account.id, archived });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        archived ? `${account.name} archived` : `${account.name} restored`,
      );
      setDialog(null);
      router.refresh();
    } catch (thrown) {
      console.error("[accounts]", thrown);
      toast.error("Could not do that. Check your connection.");
    } finally {
      setWorking(false);
    }
  }

  async function remove(account: AccountView) {
    setWorking(true);
    try {
      const result = await deleteAccount({ id: account.id });
      if (!result.ok) {
        // The page can be minutes old: a record added elsewhere since then
        // is caught by the server, and the answer is the same explanation
        // the menu would have given with fresh data.
        if (/still has records/i.test(result.error)) {
          setDialog("cannot-delete");
          return;
        }
        toast.error(result.error);
        return;
      }
      toast.success(`${account.name} deleted`);
      setDialog(null);
      onDeleted?.();
      router.refresh();
    } catch (thrown) {
      console.error("[accounts]", thrown);
      toast.error("Could not delete that. Check your connection.");
    } finally {
      setWorking(false);
    }
  }

  const which = dialog ?? shown.current;

  /** The same actions for a row's menu and the account's own screen. */
  function actionsFor(account: AccountView): RowAction[] {
    return [
      { label: "Edit", icon: Pencil, onAction: () => onEdit(account) },
      ...(account.archived
        ? [
            {
              label: "Restore",
              icon: ArchiveRestore,
              onAction: () => void setArchived(account, false),
            },
          ]
        : [
            {
              label: "Adjust balance",
              icon: Scale,
              onAction: () => {
                setAccount(account);
                setAdjusting(true);
              },
            },
            {
              label: "Archive",
              icon: Archive,
              onAction: () => ask(account, "archive"),
            },
          ]),
      {
        label: "Delete",
        icon: Trash2,
        tone: "destructive",
        onAction: () =>
          ask(account, account.usageCount > 0 ? "cannot-delete" : "delete"),
      },
    ];
  }

  const dialogs = account ? (
    <>
      <AdjustBalanceSheet
        open={adjusting}
        onOpenChange={setAdjusting}
        account={account}
      />

      {which === "archive" ? (
        <ConfirmDialog
          open={dialog === "archive"}
          onOpenChange={(open) => !open && setDialog(null)}
          title={`Archive ${account.name}?`}
          description="It leaves your lists and totals. Its records stay as they are, and you can restore it from Archived at any time."
          confirmLabel="Archive"
          tone="default"
          pending={working}
          onConfirm={() => void setArchived(account, true)}
        />
      ) : which === "delete" ? (
        <ConfirmDialog
          open={dialog === "delete"}
          onOpenChange={(open) => !open && setDialog(null)}
          title={`Delete ${account.name}?`}
          description="This account has no records, so nothing else changes. This cannot be undone."
          confirmLabel="Delete"
          pending={working}
          onConfirm={() => void remove(account)}
        />
      ) : (
        <ConfirmDialog
          open={dialog === "cannot-delete"}
          onOpenChange={(open) => !open && setDialog(null)}
          title={`${account.name} cannot be deleted`}
          description="It still has records or repeating rules. Delete or move those first. To hide the account without losing anything, use Archive."
          cancelLabel="OK"
        />
      )}
    </>
  ) : null;

  return { actionsFor, working, dialogs };
}

/** The menu on an account's own screen, which owns its edit sheet. */
export function AccountActions({ account }: { account: AccountView }) {
  const router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const { actionsFor, working, dialogs } = useAccountActions({
    onEdit: () => setEditing(true),
    onDeleted: () => router.replace("/accounts"),
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-touch"
            aria-label={`Actions for ${account.name}`}
            disabled={working}
          >
            <EllipsisVertical className="size-5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end">
          {actionsFor(account).map((action) => (
            <React.Fragment key={action.label}>
              {action.tone === "destructive" ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem
                variant={action.tone}
                onSelect={action.onAction}
              >
                <action.icon aria-hidden="true" />
                {action.label}
              </DropdownMenuItem>
            </React.Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {dialogs}
      <AccountFormSheet
        open={editing}
        onOpenChange={setEditing}
        account={account}
      />
    </>
  );
}
