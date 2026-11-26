// Synthetic signup schema for the zod-to-html-form demo. Not from a real system.
import { z } from "zod";

export const schema = z.object({
  name: z.string().min(3).max(40).describe("Your full name"),
  email: z.string().email(),
  website: z.string().url().optional(),
  age: z.number().int().min(18).max(120),
  plan: z.enum(["free", "pro"]),
  subscribed: z.boolean(),
  joined: z.date(),
  address: z.object({
    city: z.string(),
    zip: z.string().regex(/^\d{5}$/),
  }),
  tags: z.array(z.string()),
});
