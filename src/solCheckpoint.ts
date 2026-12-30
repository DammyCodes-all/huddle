import { z } from "zod";
import { conversationInput, wireDraft } from "./server/solConversation.ts";
export const checkpoint = z.strictObject({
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
