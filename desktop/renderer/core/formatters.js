export function getErrorMessage(err, fallback = "Unexpected error.") {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err.length > 0) return err;
  if (err == null) return fallback;
  return String(err);
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatFileListCounter(fileCount, moduleCount) {
  return `${pluralize(fileCount, "file")} (${pluralize(moduleCount, "module")})`;
}

export function formatRuleListCounter(visibleCount, totalCount, hasQuery = false) {
  if (hasQuery) {
    return `${visibleCount} of ${pluralize(totalCount, "rule")}`;
  }
  return pluralize(totalCount, "rule");
}
