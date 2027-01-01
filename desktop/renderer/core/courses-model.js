import { isRuleComplete, matchRule } from "./filter-matcher.js";

export function formatCourseName(courseId, courses, courseNamesById = null) {
  const list = Array.isArray(courses) ? courses : [];
  const live = list.find((c) => c.id === courseId)?.name;
  if (live) return live;
  const cached =
    courseNamesById && typeof courseNamesById[String(courseId)] === "string"
      ? courseNamesById[String(courseId)]
      : null;
  return cached ?? `Unknown course #${courseId}`;
}

export function filterCoursesByQuery(courses, rawQuery) {
  const list = Array.isArray(courses) ? courses : [];
  const q = typeof rawQuery === "string" ? rawQuery.trim().toLowerCase() : "";
  if (!q) return [...list];

  return list.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      (c.course_code ?? "").toLowerCase().includes(q) ||
      String(c.id).includes(q)
  );
}

export function filterModulesForRule(modules, rule) {
  const list = Array.isArray(modules) ? modules : [];
  if (!rule) return [];

  const matched = [];
  for (const mod of list) {
    const files = mod.files.filter((file) => matchRule(rule.courseId, file.title, rule));
    if (files.length > 0) {
      matched.push({ ...mod, files });
    }
  }
  return matched;
}

export function filterModulesBySearchQuery(modules, rawQuery) {
  const list = Array.isArray(modules) ? modules : [];
  const q = typeof rawQuery === "string" ? rawQuery.trim().toLowerCase() : "";
  if (!q) return list;

  const filtered = [];
  for (const mod of list) {
    const files = mod.name.toLowerCase().includes(q)
      ? mod.files
      : mod.files.filter((file) => file.title.toLowerCase().includes(q));
    if (files.length > 0) {
      filtered.push({ ...mod, files });
    }
  }
  return filtered;
}

export function collectCourseRuleDirectories(courseId, rules) {
  const dirs = new Set();
  for (const rule of Array.isArray(rules) ? rules : []) {
    if (rule.courseId === courseId && isRuleComplete(rule)) {
      dirs.add(rule.folderPath);
    }
  }
  return [...dirs];
}
