/** Numbers in an address line that name something other than the house. */
const NOT_A_HOUSE =
  /\b(sector|lane|gali|street|road|phase|ward|block|floor|cross|main|near|opp|opposite|behind)\b\.?\s*(no\.?\s*)?[a-z]?-?\d+\w*/gi;

/** The house or flat number for the plate by the door, or null when the address has none. */
export function houseNumber(line1: string): string | null {
  const match = line1.replace(NOT_A_HOUSE, " ").match(/\b[a-z]?-?\d{1,4}[a-z]?(\/\d{1,3})?\b/i);
  return match ? match[0].toUpperCase() : null;
}
