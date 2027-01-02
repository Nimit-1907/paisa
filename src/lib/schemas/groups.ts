import { z } from "zod";

import { UPI_ID } from "@/lib/upi";

const uuid = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

const groupName = z
  .string()
  .trim()
  .min(1, "Give the group a name.")
  .max(60, "That name is a bit long.");

const memberName = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(40, "That name is a bit long.");

/** At most 50 people in a group, you included. */
const GROUP_LIMIT = 50;

export const createGroupSchema = z
  .object({
    name: groupName,
    myName: memberName,
    names: z
      .array(memberName)
      .max(GROUP_LIMIT - 1, "A group has at most 50 people."),
  })
  .refine(
    (value) => {
      const all = [value.myName, ...value.names].map((name) =>
        name.toLowerCase(),
      );
      return new Set(all).size === all.length;
    },
    { message: "Two people have the same name.", path: ["names"] },
  );

export const renameGroupSchema = z.object({ groupId: uuid, name: groupName });
export const groupIdSchema = z.object({ groupId: uuid });
export const addMemberSchema = z.object({ groupId: uuid, name: memberName });
export const renameMemberSchema = z.object({
  memberId: uuid,
  name: memberName,
});
/** Blank takes it away. */
export const upiIdSchema = z.object({
  memberId: uuid,
  upiId: z
    .string()
    .trim()
    .refine((value) => value === "" || UPI_ID.test(value), {
      message: "A UPI ID looks like name@bank.",
    }),
});
export const memberIdSchema = z.object({ memberId: uuid });

export const joinGroupSchema = z
  .object({
    token: z
      .string()
      .regex(/^[0-9a-f]{32}$/, "This invite link does not work."),
    /** An unclaimed name to take, or none to join as `name`. */
    memberId: uuid.optional(),
    name: memberName.optional(),
  })
  .refine((value) => Boolean(value.memberId) || Boolean(value.name), {
    message: "Enter your name.",
    path: ["name"],
  });

/** Sent again after a lost answer, the same id is saved once. */
const saving = {
  saveId: uuid.optional(),
  /** They have seen that it looks like another, and mean it. */
  anyway: z.boolean().optional(),
};

/** Where it goes in your own records, when it is your money. */
const posting = {
  accountId: uuid.optional(),
  categoryId: uuid.optional(),
};

/** As the database has it. */
export const MOST_PARTS = 99;

const billFields = {
  groupId: uuid,
  note: z
    .string()
    .trim()
    .min(1, "Say what it was for.")
    .max(80, "That is a bit long."),
  /** Decimal text in the group's currency. */
  amount: z.string().trim().min(1, "Enter an amount."),
  spentOn: day,
  paidBy: uuid,
  split: z.enum(["equal", "exact"]),
  /** Equal: who shares it. Exact: each person's amount, as decimal text. */
  shares: z
    .array(
      z.object({
        memberId: uuid,
        amount: z.string().trim().optional(),
        /** Its parts, when it was split by shares. */
        parts: z.number().int().min(1).max(MOST_PARTS).optional(),
        /** Nobody typed it: a part of what the typed ones left. */
        filled: z.boolean().optional(),
      }),
    )
    .min(1, "Split it between at least one person.")
    .max(GROUP_LIMIT),
  ...posting,
};

const shareNeedsCategory = {
  check: (value: { accountId?: string; categoryId?: string }) =>
    !value.accountId || Boolean(value.categoryId),
  message: { message: "Pick a category for your share.", path: ["categoryId"] },
};

export const addBillSchema = z
  .object({ ...billFields, ...saving })
  .refine(shareNeedsCategory.check, shareNeedsCategory.message);

/** The same bill, again: everything it says can change. */
export const editBillSchema = z
  .object({ ...billFields, billId: uuid, version: z.number().int() })
  .refine(shareNeedsCategory.check, shareNeedsCategory.message);

export const settleSchema = z
  .object({
    groupId: uuid,
    fromMember: uuid,
    toMember: uuid,
    amount: z.string().trim().min(1, "Enter an amount."),
    settledOn: day,
    ...posting,
    ...saving,
  })
  .refine((value) => value.fromMember !== value.toMember, {
    message: "Settling up is between two people.",
    path: ["toMember"],
  });

export const billIdSchema = z.object({ billId: uuid });
export const settlementIdSchema = z.object({ settlementId: uuid });

/** Whether a payment arrived, and where it went in your own records. */
export const answerPaymentSchema = z.object({
  settlementId: uuid,
  groupId: uuid,
  got: z.boolean(),
  accountId: uuid.optional(),
});

export type CreateGroupInput = z.input<typeof createGroupSchema>;
export type JoinGroupInput = z.input<typeof joinGroupSchema>;
export type AddBillInput = z.input<typeof addBillSchema>;
export type EditBillInput = z.input<typeof editBillSchema>;
export type SettleInput = z.input<typeof settleSchema>;
export type AnswerPaymentInput = z.input<typeof answerPaymentSchema>;
