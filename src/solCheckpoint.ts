import { z } from "zod";
import { conversationInput, wireDraft } from "./server/solConversation.ts";
// Travel permission is private checkpoint data, never an AI input.
const amount = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const travel = z.strictObject({
  consent: z.literal(true),
  area: z.string().trim().min(1).max(120),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  mode: z.enum(["walk", "drive", "wheelchair"]),
  fixedFareMinor: amount.optional(),
  maxFareMinor: amount.positive().optional(),
  rate: z
    .strictObject({
      baseMinor: amount,
      kmMinor: amount,
      minuteMinor: amount.optional(),
    })
    .optional(),
});
export const checkpoint = z.strictObject({
  travel: travel.nullish(),
  draft: wireDraft,
  messages: z
    .array(
      z.strictObject({
        text: z.string().max(1000),
        mine: z.boolean().optional(),
      }),
    )
    .max(1000),
  previous: conversationInput.shape.previous,
  summary: conversationInput.shape.summary,
});
export type Checkpoint = z.infer<typeof checkpoint>;
