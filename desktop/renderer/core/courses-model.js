import { isRuleComplete, matchRule, testFilterMatch } from "./filter-matcher.js";

export function formatCourseName(courseId, courses) {
  const list = Array.isArray(courses) ? courses : [];
  return list.find((c) => c.id === courseId)?.name ?? `Unknown course #${courseId}`;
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
    const files = mod.files.filter((file) => testFilterMatch(rule, file.title));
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

export function buildCourseDropdownGroups(courses, rawQuery = "") {
  const matchingCourses = filterCoursesByQuery(courses, rawQuery);
  if (matchingCourses.length === 0) return [];

  return [
    {
      heading: "Courses",
      options: matchingCourses.map((course) => ({
        key: `course:${course.id}`,
        value: { kind: "course", id: course.id },
        label: course.name,
        sublabel: course.course_code || ""
      }))
    }
  ];
}

export function prepareCourseModuleRows(courseId, modules, rules, filesByDir) {
  const preparedModules = [];
  let totalFiles = 0;

  for (const mod of Array.isArray(modules) ? modules : []) {
    const rows = mod.files.map((file) => {
      const matchedRule = matchRule(courseId, file.title, rules);
      const dirFiles = matchedRule ? filesByDir.get(matchedRule.folderPath) : null;
      const existsOnDisk = Boolean(dirFiles && dirFiles.has(file.title));
      return { file, matchedRule, existsOnDisk };
    });
    totalFiles += rows.length;
    preparedModules.push({ id: mod.id, name: mod.name, rows });
  }

  return { modules: preparedModules, totalFiles };
}

export function prepareRuleMatchedViewData(rule, modules, filesByDir) {
  const isComplete = isRuleComplete(rule);
  const dirFiles = isComplete ? filesByDir.get(rule.folderPath) : null;

  const preparedModules = [];
  const allFiles = [];
  const missingFiles = [];

  for (const mod of Array.isArray(modules) ? modules : []) {
    const rows = mod.files.map((file) => {
      const existsOnDisk = Boolean(dirFiles && dirFiles.has(file.title));
      allFiles.push(file);
      if (!existsOnDisk) {
        missingFiles.push(file);
      }
      return { file, existsOnDisk };
    });
    preparedModules.push({ id: mod.id, name: mod.name, rows });
  }

  return {
    isComplete,
    modules: preparedModules,
    allFiles,
    missingFiles,
    totalFiles: allFiles.length
  };
}
