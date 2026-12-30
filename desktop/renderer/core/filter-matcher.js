export const FILTER_TYPE_LABELS = {
  allFiles: "All course files",
  startsWith: "Starts with",
  endsWith: "Ends with",
  contains: "Contains",
  regex: "Regex"
};

export function validateFilter(filterType, filterValue) {
  if (!(filterType in FILTER_TYPE_LABELS)) {
    return { valid: false, regex: null, error: "Invalid rule type." };
  }

  if (filterType === "allFiles") {
    return {valid: true, regex: null, error: null}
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

  if (rule.filterType === "allFiles") {
    return true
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
 * Checks whether a course file matches a single defined rule.
 */
export function matchRule(courseId, filename, rule) {
  if (!rule || rule.courseId !== courseId) return false;
  return testFilterMatch(rule, filename);
}

/**
 * Lists all COMPLETE rules matching a course file in evaluation order.
 */
export function listRulesMatchingCourseFile(courseId, filename, rules) {
  if (!Array.isArray(rules)) return [];
  return rules.filter(
    (rule) => isRuleComplete(rule) && matchRule(courseId, filename, rule)
  );
}
