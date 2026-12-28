import { z } from "zod";

const uuid = z.string().uuid();

/** "I lent" or "I borrowed": the start of a debt, with whom and through what. */
export const recordDebtSchema = z
  .object({
    direction: z.enum(["lent", "borrowed"]),
    /** An existing person, or none when `personName` names a new one. */
    personId: uuid.optional(),
    personName: z
      .string()
      .trim()
      .max(60, "That name is a bit long.")
      .optional(),
    /** Decimal text, parsed with the user's decimal places. */
    amount: z.string().trim().min(1, "Enter an amount."),
    accountId: uuid,
    /** `yyyy-mm-dd` in the user's calendar. */
    on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
    dueOn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .or(z.literal("")),
    note: z.string().trim().max(200, "That note is a bit long.").optional(),
  })
  .refine((value) => !value.dueOn || value.dueOn >= value.on, {
    message: "Settle by is before the day it happened.",
    path: ["dueOn"],
  });

/** Money coming back, or going back: part or all of what is owed. */
export const settleDebtSchema = z.object({
  personId: uuid,
  amount: z.string().trim().min(1, "Enter an amount."),
  accountId: uuid,
});

export const movementIdSchema = z.object({ id: uuid });

/** A page of a person's history: before an instant, when given. */
export const personHistorySchema = z.object({
  personId: uuid,
  /** The last movement shown, by its instant and id. */
  before: z
    .object({
      at: z.string().datetime({ offset: true }),
      id: uuid,
    })
    .optional(),
});

export const renamePersonSchema = z.object({
  id: uuid,
  name: z
    .string()
    .trim()
    .min(1, "Give them a name.")
    .max(60, "That name is a bit long."),
});

export type RecordDebtInput = z.input<typeof recordDebtSchema>;
