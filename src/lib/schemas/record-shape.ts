import { z } from "zod";

import type { TransactionType } from "@/lib/schemas/transactions";

/**
 * The rules `transactions_shape_check` enforces, with readable messages.
 * A record and the rule that repeats it have the same shape.
 */
export function checkShape(
  value: {
    type: TransactionType;
    accountId: string;
    toAccountId?: string | null;
    categoryId?: string | null;
  },
  ctx: z.RefinementCtx,
) {
  if (value.type === "transfer") {
    if (!value.toAccountId) {
      ctx.addIssue({
        code: "custom",
        path: ["toAccountId"],
        message: "Choose the account the money goes to.",
      });
    } else if (value.toAccountId === value.accountId) {
      ctx.addIssue({
        code: "custom",
        path: ["toAccountId"],
        message: "A transfer needs two different accounts.",
      });
    }

    if (value.categoryId) {
      ctx.addIssue({
        code: "custom",
        path: ["categoryId"],
        message:
          "Transfers move money between accounts, so they have no category.",
      });
    }

    return;
  }

  if (!value.categoryId) {
    ctx.addIssue({
      code: "custom",
      path: ["categoryId"],
      message: "Pick a category.",
    });
  }

  if (value.toAccountId) {
    ctx.addIssue({
      code: "custom",
      path: ["toAccountId"],
      message: "Only a transfer has a destination account.",
    });
  }
}
