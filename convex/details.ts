import { v } from "convex/values";
const field = v.optional(v.object({ text: v.string(), firm: v.boolean() }));
export const details = v.object({
  origin: field,
  transport: field,
  interests: field,
  dietary: field,
  accessibility: field,
  dealBreakers: field,
  needs: field,
});
