/**
 * Age / birth-year / grade eligibility.
 *
 * Icelandic programmes usually define eligibility by birth year ("börn fædd 2017–2019") or by
 * school grade; "6–9 ára" is conventionally interpreted per birth cohort (the age the child
 * reaches during the calendar year). We therefore use:
 *   ageInSeason   = season − birthYear
 *   gradeInSpring = season − birthYear − 6   (grade just completed before the summer;
 *                                              children start 1. bekkur the autumn they turn 6)
 * When a course publishes several rules, all must be satisfied.
 * When a course publishes no rule at all, eligibility is UNKNOWN – never assumed. ACC-2
 */

export type EligibilityRule = {
  ageMin: number | null;
  ageMax: number | null;
  birthYearMin: number | null;
  birthYearMax: number | null;
  gradeMin: number | null;
  gradeMax: number | null;
};

export type EligibilityResult =
  | { status: "eligible" }
  | { status: "ineligible"; reason: string }
  | { status: "unknown"; reason: string };

export function ageInSeason(birthYear: number, season: number): number {
  return season - birthYear;
}

export function gradeInSpring(birthYear: number, season: number): number {
  return season - birthYear - 6;
}

export function checkEligibility(
  rule: EligibilityRule,
  child: { birthYear: number; grade?: number | null },
  season: number,
): EligibilityResult {
  const hasAge = rule.ageMin != null || rule.ageMax != null;
  const hasBirth = rule.birthYearMin != null || rule.birthYearMax != null;
  const hasGrade = rule.gradeMin != null || rule.gradeMax != null;
  if (!hasAge && !hasBirth && !hasGrade) {
    return { status: "unknown", reason: "The provider has not published an age requirement." };
  }

  if (hasBirth) {
    if (rule.birthYearMin != null && child.birthYear < rule.birthYearMin)
      return { status: "ineligible", reason: `For children born ${rule.birthYearMin} or later.` };
    if (rule.birthYearMax != null && child.birthYear > rule.birthYearMax)
      return { status: "ineligible", reason: `For children born ${rule.birthYearMax} or earlier.` };
  }
  if (hasAge) {
    const age = ageInSeason(child.birthYear, season);
    if (rule.ageMin != null && age < rule.ageMin)
      return { status: "ineligible", reason: `Minimum age ${rule.ageMin} (child turns ${age} in ${season}).` };
    if (rule.ageMax != null && age > rule.ageMax)
      return { status: "ineligible", reason: `Maximum age ${rule.ageMax} (child turns ${age} in ${season}).` };
  }
  if (hasGrade) {
    const grade = child.grade ?? gradeInSpring(child.birthYear, season);
    if (rule.gradeMin != null && grade < rule.gradeMin)
      return { status: "ineligible", reason: `From grade ${rule.gradeMin}.` };
    if (rule.gradeMax != null && grade > rule.gradeMax)
      return { status: "ineligible", reason: `Up to grade ${rule.gradeMax}.` };
  }
  return { status: "eligible" };
}

export function describeEligibility(rule: EligibilityRule): string | null {
  const parts: string[] = [];
  if (rule.ageMin != null || rule.ageMax != null) {
    if (rule.ageMin != null && rule.ageMax != null) parts.push(`Ages ${rule.ageMin}–${rule.ageMax}`);
    else if (rule.ageMin != null) parts.push(`Ages ${rule.ageMin}+`);
    else parts.push(`Up to age ${rule.ageMax}`);
  }
  if (rule.birthYearMin != null || rule.birthYearMax != null) {
    if (rule.birthYearMin != null && rule.birthYearMax != null)
      parts.push(
        rule.birthYearMin === rule.birthYearMax
          ? `Born ${rule.birthYearMin}`
          : `Born ${rule.birthYearMin}–${rule.birthYearMax}`,
      );
    else if (rule.birthYearMin != null) parts.push(`Born ${rule.birthYearMin} or later`);
    else parts.push(`Born ${rule.birthYearMax} or earlier`);
  }
  if (rule.gradeMin != null || rule.gradeMax != null) {
    if (rule.gradeMin != null && rule.gradeMax != null) parts.push(`Grades ${rule.gradeMin}–${rule.gradeMax}`);
    else if (rule.gradeMin != null) parts.push(`Grade ${rule.gradeMin}+`);
    else parts.push(`Up to grade ${rule.gradeMax}`);
  }
  return parts.length ? parts.join(" · ") : null;
}
