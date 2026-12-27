export const categories = [
  "origin",
  "transport",
  "interests",
  "dietary",
  "accessibility",
  "dealBreakers",
  "needs",
] as const;
export type Category = (typeof categories)[number];
export type Details = Partial<
  Record<Category, { text: string; firm: boolean }>
>;

export const questions: Record<Category, [string, string]> = {
  origin: [
    "Starting neighbourhood",
    "Where would you leave from? Give a neighbourhood only, never a street address.",
  ],
  transport: ["Transport", "How would you like to get there and back?"],
  interests: ["Interests", "What would you enjoy doing?"],
  dietary: ["Dietary needs", "What food requirements should we consider?"],
  accessibility: [
    "Accessibility",
    "What would make the outing accessible for you?",
  ],
  dealBreakers: ["Deal-breakers", "What should we rule out?"],
  needs: ["Other needs", "What else would you like me to keep in mind?"],
};
export function defaultFirm(key: Category) {
  return key !== "interests" && key !== "transport";
}
