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

export function truncateMiddle(text, maxLength = 38) {
  if (typeof text !== "string") return "";
  if (text.length <= maxLength) return text;
  if (maxLength < 5) {
    return `${text.slice(0, Math.max(1, maxLength - 1))}…`;
  }
  const headLen = Math.ceil((maxLength - 1) / 2);
  const tailLen = Math.floor((maxLength - 1) / 2);
  return `${text.slice(0, headLen)}…${text.slice(text.length - tailLen)}`;
}

export function formatRulePopoverOptionLabel(rule, maxPathLength = 38) {
  return `${rule.name} (${truncateMiddle(rule.folderPath ?? "", maxPathLength)})`;
}
