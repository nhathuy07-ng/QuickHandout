export const FILTER_TYPE_LABELS = {
  startsWith: "Starts with",
  endsWith: "Ends with",
  contains: "Contains",
  regex: "Regex"
};

export function validateFilter(filterType, filterValue) {
  if (!(filterType in FILTER_TYPE_LABELS)) {
    return { valid: false, regex: null, error: "Invalid rule type." };
  }

  if (typeof filterValue !== "string" || filterValue.trim().length === 0) {
    return { valid: false, regex: null, error: "Rule value cannot be empty." };
  }

  if (filterType === "regex") {
    try {
      return { valid: true, regex: new RegExp(filterValue), error: null };
    } catch (err) {
      return {
        valid: false,
        regex: null,
        error: err instanceof Error ? err.message : "Invalid regular expression."
      };
    }
  }

  return { valid: true, regex: null, error: null };
}

export function isRuleComplete(rule) {
  return Boolean(rule && typeof rule.folderPath === "string" && rule.folderPath.length > 0);
}

export function testFilterMatch(rule, filename) {
  if (!rule || typeof filename !== "string") return false;
  const validation = validateFilter(rule.filterType, rule.filterValue);
  if (!validation.valid) return false;

  if (rule.filterType === "regex") {
    return validation.regex.test(filename);
  }

  const hay = filename.toLowerCase();
  const needle = rule.filterValue.toLowerCase();

  switch (rule.filterType) {
    case "startsWith":
      return hay.startsWith(needle);
    case "endsWith":
      return hay.endsWith(needle);
    case "contains":
      return hay.includes(needle);
    default:
      return false;
  }
}

/**
 * Finds the matching COMPLETE rule for a course file.
 * Rules are evaluated in order; the LAST matching complete rule wins.
 */
export function matchRule(courseId, filename, rules) {
  let winner = null;
  for (const rule of rules) {
    if (rule.courseId !== courseId) continue;
    if (!isRuleComplete(rule)) continue;
    if (testFilterMatch(rule, filename)) {
      winner = rule;
    }
  }
  return winner;
}

export function deduplicateRuleName(rawName, usedNames) {
  const base = rawName.trim();
  let candidate = base;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${base} (${counter})`;
    counter++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

