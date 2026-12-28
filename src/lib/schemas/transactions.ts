import { z } from "zod";

/**
 * The shape rules, mirrored from the database.
 *
 * transactions_shape_check already refuses a transfer with no destination or
 * an expense with no category, but a constraint violation reaches the user
 * as "new row violates check constraint". Checking the same rules here is
 * what turns that into a sentence. The database stays the authority.
 */

const uuid = z.string().uuid();

export const TRANSACTION_TYPES = ["expense", "income", "transfer"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const RECURRENCE_FREQUENCIES = [
  "daily",
  "weekly",
  "monthly",
  "yearly",
] as const;
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number];

export const REPEAT_LABELS: Record<RecurrenceFrequency | "none", string> = {
  none: "Does not repeat",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

const transactionFields = {
  type: z.enum(TRANSACTION_TYPES),
  /** What the keypad produced, parsed with the user's decimal places. */
  amount: z.string().trim().min(1, "Enter an amount."),
  accountId: uuid,
  toAccountId: uuid.nullable().optional(),
  categoryId: uuid.nullable().optional(),
  note: z
    .string()
    .trim()
    .max(500, "That note is a bit long.")
    .nullable()
    .optional(),
  /** Who was paid, or who paid. */
  payee: z
    .string()
    .trim()
    .max(80, "That name is a bit long.")
    .nullable()
    .optional(),
  /** Tag names; new ones are made as the record is saved. */
  tags: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(30, "A tag is at most 30 characters.")
        // A filter link lists tags with commas between them.
        .refine((name) => !name.includes(","), "A tag cannot have a comma."),
    )
    .max(10, "At most ten tags on a record.")
    .optional(),
  /** ISO instant. */
  occurredAt: z.string().min(1, "Pick a date."),
};

/** The rules transactions_shape_check enforces, with readable messages. */
function checkShape(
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

export const createTransactionSchema = z
  .object(transactionFields)
  .superRefine(checkShape);

export const updateTransactionSchema = z
  .object({
    ...transactionFields,
    id: uuid,
  })
  .superRefine(checkShape);

export const transactionIdSchema = z.object({ id: uuid });

/** The most records one Delete or Move takes: the database's limit too. */
export const PICK_LIMIT = 500;

const pickedIds = z
  .array(uuid)
  .min(1)
  .max(PICK_LIMIT, `At most ${PICK_LIMIT} records at a time.`);

/** Several records at once: delete, or move to an account. */
export const transactionIdsSchema = z.object({ ids: pickedIds });

export const moveTransactionsSchema = z.object({
  ids: pickedIds,
  accountId: uuid,
});

/** Undo of a move: each record back to the account it came from. */
export const returnTransactionsSchema = z.object({
  moves: z
    .array(z.object({ id: uuid, accountId: uuid }))
    .min(1)
    .max(PICK_LIMIT),
});

/** "Worth it?" on a spend: true, false (a regret), or null to take it off. */
export const worthItSchema = z.object({
  id: uuid,
  worthIt: z.boolean().nullable(),
});

/** Re-inserting a deleted row, id and all, so undo restores exactly it. */
export const restoreTransactionSchema = z
  .object({
    ...transactionFields,
    id: uuid,
    recurringRuleId: uuid.nullable().optional(),
    // So an undone delete keeps its "Worth it?".
    worthIt: z.boolean().nullable().optional(),
  })
  .superRefine(checkShape);

export type CreateTransactionInput = z.input<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.input<typeof updateTransactionSchema>;
export type RestoreTransactionInput = z.input<typeof restoreTransactionSchema>;

/* ------------------------------------------------------------- filters --- */

export const transactionFiltersSchema = z.object({
  /** Trigram search over the note. */
  search: z.string().trim().max(100).optional(),
  types: z.array(z.enum(TRANSACTION_TYPES)).optional(),
  accountIds: z.array(uuid).max(50).optional(),
  categoryIds: z.array(uuid).max(100).optional(),
  /** Records carrying any of these tags, by name. */
  tagNames: z.array(z.string().trim().min(1).max(30)).max(20).optional(),
  /** Decimal text, parsed with the user's decimal places. */
  minAmount: z.string().trim().max(20).optional(),
  maxAmount: z.string().trim().max(20).optional(),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  /** Spends marked worth it, or regretted. */
  worth: z.enum(["worth", "regret"]).optional(),
});

export type TransactionFilters = z.infer<typeof transactionFiltersSchema>;

/** The URL parameters the filter sheet owns, for clearing them in one go. */
export const FILTER_PARAM_KEYS = [
  "q",
  "type",
  "account",
  "category",
  "tag",
  "min",
  "max",
  "from",
  "to",
  "worth",
] as const;
