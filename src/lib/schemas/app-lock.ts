import { z } from "zod";

/** Four to six digits, and nothing else. */
export const pinSchema = z
  .string()
  .regex(/^[0-9]{4,6}$/, "A PIN is 4 to 6 digits.");

export const unlockSchema = z.object({ pin: pinSchema });

export const setPinSchema = z
  .object({
    pin: pinSchema,
    confirm: z.string(),
    /** Not needed to turn the lock on, or within ten minutes of signing in. */
    current: z.string().max(6).optional(),
  })
  .refine((value) => value.pin === value.confirm, {
    message: "The two PINs are different.",
    path: ["confirm"],
  });

export const removePinSchema = z.object({
  current: z.string().max(6).optional(),
});

export type SetPinInput = z.input<typeof setPinSchema>;
export type RemovePinInput = z.input<typeof removePinSchema>;
