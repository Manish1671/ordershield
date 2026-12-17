import { DEFAULT_RULES, RuleInputSchema } from "@ordershield/shared";

/** Rows for the starter rule set every new brand gets (editable in the dashboard). */
export function defaultRuleRows(brandId: string) {
  return DEFAULT_RULES.map((input) => {
    const r = RuleInputSchema.parse(input);
    return {
      brandId,
      name: r.name,
      description: r.description ?? null,
      priority: r.priority,
      enabled: r.enabled,
      stopOnMatch: r.stopOnMatch,
      conditions: r.conditions as object,
      actions: r.actions as object[],
    };
  });
}
