import { formatCourseName } from "./courses-model.js";
import { FILTER_TYPE_LABELS, validateFilter } from "./filter-matcher.js";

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

export function formatRuleCondition(rule) {
  const typeLabel = FILTER_TYPE_LABELS[rule.filterType] ?? rule.filterType;

  if (rule.filterType == "allFiles") {
    return `${typeLabel}`
  }

  return `${typeLabel}: "${rule.filterValue}"`;
}

export function filterRulesByQuery(rules, courses, rawQuery, courseNamesById = null) {
  const list = Array.isArray(rules) ? rules : [];
  const q = typeof rawQuery === "string" ? rawQuery.trim().toLowerCase() : "";
  if (!q) return [...list];

  return list.filter((rule) => {
    const courseName = formatCourseName(rule.courseId, courses, courseNamesById).toLowerCase();
    const typeLabel = (FILTER_TYPE_LABELS[rule.filterType] ?? rule.filterType).toLowerCase();
    return (
      rule.name.toLowerCase().includes(q) ||
      courseName.includes(q) ||
      typeLabel.includes(q) ||
      (rule.filterValue ?? "").toLowerCase().includes(q)
    );
  });
}

export function listSaveRulesForDropdown(rules, courses, rawQuery = "", courseNamesById = null) {
  return filterRulesByQuery(rules, courses, rawQuery, courseNamesById).map((rule) => ({
    value: { kind: "rule", id: rule.id, courseId: rule.courseId },
    label: rule.name,
    sublabel: `${formatCourseName(rule.courseId, courses, courseNamesById)} · ${formatRuleCondition(rule)}`
  }));
}

function validateCommonRuleFields({ name, courseId, filterType, filterValue }) {
  const trimmedName = typeof name === "string" ? name.trim() : "";
  if (!trimmedName) {
    return { valid: false, error: "Rule name is required." };
  }
  if (typeof courseId !== "number") {
    return { valid: false, error: "Select a course first." };
  }
  const filterCheck = validateFilter(filterType, filterValue);
  if (!filterCheck.valid) {
    return { valid: false, error: filterCheck.error };
  }
  return { valid: true, error: null };
}

export function validateNewRuleDraft(draft) {
  const baseCheck = validateCommonRuleFields(draft);
  if (!baseCheck.valid) return baseCheck;
  if (typeof draft.folderPath !== "string" || draft.folderPath.length === 0) {
    return { valid: false, error: "Choose a destination folder." };
  }
  return { valid: true, error: null };
}

export function validateEditedRuleDraft(draft) {
  return validateCommonRuleFields(draft);
}

export function createRuleInList(draft, existingRules, idGenerator = () => crypto.randomUUID()) {
  const usedNames = new Set(existingRules.map((r) => r.name.toLowerCase()));
  const rule = {
    id: idGenerator(),
    name: deduplicateRuleName(draft.name, usedNames),
    courseId: draft.courseId,
    filterType: draft.filterType,
    filterValue: draft.filterValue,
    folderPath: draft.folderPath ?? null,
    folderName: draft.folderName ?? null
  };
  return {
    rule,
    nextRules: [...existingRules, rule]
  };
}

export function updateRuleInList(ruleId, draft, existingRules) {
  const usedNames = new Set(
    existingRules.filter((r) => r.id !== ruleId).map((r) => r.name.toLowerCase())
  );
  const rule = {
    id: ruleId,
    name: deduplicateRuleName(draft.name, usedNames),
    courseId: draft.courseId,
    filterType: draft.filterType,
    filterValue: draft.filterValue,
    folderPath: draft.folderPath ?? null,
    folderName: draft.folderName ?? null
  };
  return {
    rule,
    nextRules: existingRules.map((r) => (r.id === ruleId ? rule : r))
  };
}

export function removeRuleFromList(ruleId, existingRules) {
  return existingRules.filter((r) => r.id !== ruleId);
}

export function serializeRulesForExport(rules) {
  const exported = (Array.isArray(rules) ? rules : []).map((r) => ({
    id: r.id,
    name: r.name,
    courseId: r.courseId,
    filterType: r.filterType,
    filterValue: r.filterValue
  }));
  return { version: 2, filters: exported };
}

export function parseImportedRulesJson(jsonText, idGenerator = () => crypto.randomUUID()) {
  const parsed = JSON.parse(jsonText);
  const list = Array.isArray(parsed?.filters)
    ? parsed.filters
    : Array.isArray(parsed)
      ? parsed
      : null;
  if (!list) return [];

  const pending = [];
  for (const item of list) {
    if (typeof item?.courseId !== "number") continue;
    if (typeof item?.name !== "string" || item.name.trim().length === 0) continue;
    if (!validateFilter(item.filterType, item.filterValue).valid) continue;

    pending.push({
      id: idGenerator(),
      name: item.name.trim(),
      courseId: item.courseId,
      filterType: item.filterType,
      filterValue: item.filterValue,
      folderPath: null,
      folderName: null
    });
  }
  return pending;
}

export function mergeImportedRules(
  existingRules,
  pendingRules,
  stagedByRuleId,
  { eraseExisting = false, idGenerator = () => crypto.randomUUID() } = {}
) {
  const base = eraseExisting ? [] : [...existingRules];
  const usedNames = new Set(base.map((r) => r.name.toLowerCase()));
  const nextRules = [...base];

  for (const rule of pendingRules) {
    const change = stagedByRuleId.get(rule.id) ?? { action: "keep-null", dir: null };
    if (change.action === "remove") continue;

    const pickedDir = change.action === "pick" && change.dir ? change.dir : null;
    nextRules.push({
      id: idGenerator(),
      name: deduplicateRuleName(rule.name, usedNames),
      courseId: rule.courseId,
      filterType: rule.filterType,
      filterValue: rule.filterValue,
      folderPath: pickedDir ? pickedDir.path : null,
      folderName: pickedDir ? pickedDir.name : null
    });
  }

  return nextRules;
}

export function applyMissingFolderFixesToRules(existingRules, missingRules, stagedByRuleId) {
  const missingIds = new Set(missingRules.map((r) => r.id));
  const nextRules = [];

  for (const rule of existingRules) {
    if (!missingIds.has(rule.id)) {
      nextRules.push(rule);
      continue;
    }
    const change = stagedByRuleId.get(rule.id) ?? { action: "keep-null", dir: null };
    if (change.action === "remove") continue;

    if (change.action === "pick" && change.dir) {
      nextRules.push({
        ...rule,
        folderPath: change.dir.path,
        folderName: change.dir.name
      });
    } else {
      nextRules.push({
        ...rule,
        folderPath: null,
        folderName: null
      });
    }
  }

  return nextRules;
}
