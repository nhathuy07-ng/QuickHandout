import { formatCourseName } from "./courses-model.js";
import { isRuleComplete, testFilterMatch } from "./filter-matcher.js";

export function buildDownloadsDropdownSpecialSpecs(downloadsPath, rawQuery = "") {
  const q = typeof rawQuery === "string" ? rawQuery.trim().toLowerCase() : "";
  const specials = [
    {
      value: { kind: "all", id: "all" },
      label: "All downloads",
      sublabel: "Save rules & Downloads folder"
    },
    {
      value: { kind: "downloads-folder", id: "downloads" },
      label: "Downloads folder",
      sublabel: downloadsPath || "Unorganized downloads"
    }
  ];

  if (!q) return specials;
  return specials.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.sublabel.toLowerCase().includes(q)
  );
}

export function matchOnDiskFilesForRule(rule, diskFilenames) {
  if (!isRuleComplete(rule) || !Array.isArray(diskFilenames)) return [];
  return diskFilenames
    .filter((filename) => testFilterMatch(rule, filename))
    .sort((a, b) => a.localeCompare(b));
}

export function matchTrackedUnorganizedFilesOnDisk(trackedEntries, diskFilenames) {
  if (!Array.isArray(trackedEntries) || !Array.isArray(diskFilenames)) return [];
  const onDiskSet = new Set(diskFilenames);
  return trackedEntries
    .filter((entry) => entry && typeof entry.filename === "string" && onDiskSet.has(entry.filename))
    .sort((a, b) => a.filename.localeCompare(b.filename));
}

export function groupDownloadedFilesByCourseAndModule(fileItems, courses, courseNamesById = null) {
  const courseMap = new Map();

  for (const item of Array.isArray(fileItems) ? fileItems : []) {
    if (!item || typeof item.filename !== "string" || typeof item.dirPath !== "string") continue;

    const courseHeading =
      typeof item.courseId === "number"
        ? formatCourseName(item.courseId, courses, courseNamesById)
        : item.courseName || "Unorganized downloads";
    const subgroupHeading = item.moduleName || "Downloads folder";

    if (!courseMap.has(courseHeading)) {
      courseMap.set(courseHeading, new Map());
    }
    const subgroupMap = courseMap.get(courseHeading);
    if (!subgroupMap.has(subgroupHeading)) {
      subgroupMap.set(subgroupHeading, new Map());
    }
    const fileMap = subgroupMap.get(subgroupHeading);
    const dedupKey = `${item.dirPath}\0${item.filename}`;
    if (!fileMap.has(dedupKey)) {
      fileMap.set(dedupKey, { filename: item.filename, dirPath: item.dirPath });
    }
  }

  return [...courseMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([courseHeading, subgroupMap]) => ({
      courseHeading,
      subgroups: [...subgroupMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([heading, fileMap]) => ({
          heading,
          files: [...fileMap.values()].sort((a, b) => a.filename.localeCompare(b.filename))
        }))
    }));
}

export function filterGroupedDownloadsByQuery(courseGroups, rawQuery) {
  const groups = Array.isArray(courseGroups) ? courseGroups : [];
  const q = typeof rawQuery === "string" ? rawQuery.trim().toLowerCase() : "";
  if (!q) return groups;

  const filtered = [];
  for (const courseGroup of groups) {
    if (courseGroup.courseHeading.toLowerCase().includes(q)) {
      filtered.push(courseGroup);
      continue;
    }

    const matchingSubgroups = [];
    for (const subgroup of courseGroup.subgroups) {
      if (subgroup.heading.toLowerCase().includes(q)) {
        matchingSubgroups.push(subgroup);
        continue;
      }
      const files = subgroup.files.filter((file) =>
        file.filename.toLowerCase().includes(q)
      );
      if (files.length > 0) {
        matchingSubgroups.push({ ...subgroup, files });
      }
    }

    if (matchingSubgroups.length > 0) {
      filtered.push({ ...courseGroup, subgroups: matchingSubgroups });
    }
  }
  return filtered;
}

export function countGroupedDownloadFiles(courseGroups) {
  let totalFiles = 0;
  let groupCount = 0;
  for (const courseGroup of Array.isArray(courseGroups) ? courseGroups : []) {
    for (const subgroup of courseGroup.subgroups) {
      groupCount++;
      totalFiles += subgroup.files.length;
    }
  }
  return { totalFiles, groupCount };
}
