import { z } from "zod";

const uuid = z.string().uuid();

export const approveSmsSchema = z.object({
  id: uuid,
  type: z.enum(["expense", "income"]),
  /** Decimal text in the user's currency. */
  amount: z.string().trim().min(1, "Enter an amount."),
  accountId: z.string().uuid("Pick an account."),
  categoryId: z.string().uuid("Pick a category."),
  payee: z
    .string()
    .trim()
    .min(1, "Say who it was.")
    .max(80, "That name is a bit long."),
});

export const smsIdSchema = z.object({ id: uuid });

export type ApproveSmsInput = z.input<typeof approveSmsSchema>;
