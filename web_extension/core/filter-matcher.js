export const FILTER_TYPE_LABELS = {
  startsWith: "Starts with",
  endsWith: "Ends with",
  contains: "Contains",
  regex: "Regex"
};

/**
 * Validates a filter type and value.
 * - For "startsWith" / "endsWith" / "contains": requires non-empty string
 *   (matched case-insensitively without regex compilation).
 * - For "regex": compiles with `new RegExp(filterValue)` and reports syntax errors.
 *
 * @param {"startsWith" | "endsWith" | "contains" | "regex"} filterType
 * @param {string} filterValue
 * @returns {{ valid: boolean, regex: RegExp | null, error: string | null }}
 */
export function validateFilter(filterType, filterValue) {
  if (!(filterType in FILTER_TYPE_LABELS)) {
    return { valid: false, regex: null, error: "Invalid filter type." };
  }

  if (typeof filterValue !== "string" || filterValue.trim().length === 0) {
    return { valid: false, regex: null, error: "Filter value cannot be empty." };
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

/**
 * Returns true if a filter has a non-null directory handle reference.
 *
 * @param {object} filter
 * @param {Map<string, { id: string, name: string, handle: FileSystemDirectoryHandle | null }>} handlesById
 * @returns {boolean}
 */
export function isFilterComplete(filter, handlesById) {
  if (!filter || !filter.handleId) return false;
  const record = handlesById.get(filter.handleId);
  return Boolean(record && record.handle);
}

/**
 * Tests whether a single filter rule matches `filename`.
 * Uses case-insensitive string matching for "startsWith" / "endsWith" / "contains",
 * and RegExp testing for "regex".
 *
 * @param {{ filterType: "startsWith" | "endsWith" | "contains" | "regex", filterValue: string }} filter
 * @param {string} filename
 * @returns {boolean}
 */
export function testFilterMatch(filter, filename) {
  if (!filter || typeof filename !== "string") return false;
  const validation = validateFilter(filter.filterType, filter.filterValue);
  if (!validation.valid) return false;

  if (filter.filterType === "regex") {
    return validation.regex.test(filename);
  }

  const hay = filename.toLowerCase();
  const needle = filter.filterValue.toLowerCase();

  switch (filter.filterType) {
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
 * Finds the matching COMPLETE filter for a course file.
 * Incomplete filters (missing/null dirHandle) are skipped.
 * Rules are evaluated in order; the LAST matching complete filter wins.
 *
 * @param {number} courseId
 * @param {string} filename
 * @param {Array<{ id: string, courseId: number, filterType: "startsWith" | "endsWith" | "contains" | "regex", filterValue: string, folderName: string | null, handleId: string | null }>} filters
 * @param {Map<string, { id: string, name: string, handle: FileSystemDirectoryHandle | null }>} handlesById
 * @returns {object | null}
 */
export function matchFilter(courseId, filename, filters, handlesById) {
  let winner = null;

  for (const filter of filters) {
    if (filter.courseId !== courseId) continue;
    if (!isFilterComplete(filter, handlesById)) continue;
    if (testFilterMatch(filter, filename)) {
      winner = filter;
    }
  }

  return winner;
}

/**
 * Returns a unique filter name against `usedNames` (case-insensitive Set of lowercase names).
 * Appends ` (2)`, ` (3)`, ... if the name is already taken.
 * Adds the returned lowercase name to `usedNames`.
 *
 * @param {string} rawName
 * @param {Set<string>} usedNames
 * @returns {string}
 */
export function deduplicateFilterName(rawName, usedNames) {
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

