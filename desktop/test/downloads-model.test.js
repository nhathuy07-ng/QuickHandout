const assert = require("node:assert/strict");
const test = require("node:test");

test("downloads-model builds special dropdown entries and matches files on disk", async () => {
  const {
    buildDownloadsDropdownSpecialSpecs,
    matchOnDiskFilesForRule,
    matchTrackedUnorganizedFilesOnDisk
  } = await import("../renderer/core/downloads-model.js");

  const allSpecials = buildDownloadsDropdownSpecialSpecs("/home/user/Downloads", "");
  assert.equal(allSpecials.length, 2);
  assert.deepEqual(allSpecials[0].value, { kind: "all", id: "all" });
  assert.deepEqual(allSpecials[1].value, { kind: "downloads-folder", id: "downloads" });
  assert.equal(allSpecials[1].sublabel, "/home/user/Downloads");

  const filteredSpecials = buildDownloadsDropdownSpecialSpecs("/home/user/Downloads", "folder");
  assert.equal(filteredSpecials.length, 2);
  const onlyDownloads = buildDownloadsDropdownSpecialSpecs("/home/user/Downloads", "/home/user");
  assert.equal(onlyDownloads.length, 1);
  assert.equal(onlyDownloads[0].label, "Downloads folder");

  const completeRule = {
    id: "r1",
    name: "Slides",
    courseId: 10,
    filterType: "endsWith",
    filterValue: ".pdf",
    folderPath: "/course/slides"
  };
  const incompleteRule = { ...completeRule, folderPath: null };

  assert.deepEqual(
    matchOnDiskFilesForRule(completeRule, ["Lecture2.pdf", "Notes.txt", "Lecture1.pdf"]),
    ["Lecture1.pdf", "Lecture2.pdf"]
  );
  assert.deepEqual(matchOnDiskFilesForRule(incompleteRule, ["Lecture1.pdf"]), []);

  const tracked = [
    { filename: "Syllabus.pdf", courseId: 10, courseName: "OS", moduleName: "Intro" },
    { filename: "Deleted.pdf", courseId: 10, courseName: "OS", moduleName: "Intro" },
    { filename: "Alpha.pdf", courseId: 10, courseName: "OS", moduleName: "Intro" }
  ];
  assert.deepEqual(
    matchTrackedUnorganizedFilesOnDisk(tracked, ["Syllabus.pdf", "Alpha.pdf", "Unrelated.jpg"]).map(
      (item) => item.filename
    ),
    ["Alpha.pdf", "Syllabus.pdf"]
  );
});

test("downloads-model groups, filters, and counts two-level course/module downloads", async () => {
  const {
    countGroupedDownloadFiles,
    filterGroupedDownloadsByQuery,
    groupDownloadedFilesByCourseAndModule
  } = await import("../renderer/core/downloads-model.js");

  const items = [
    {
      filename: "Lecture01.pdf",
      dirPath: "/course/slides",
      courseId: 10,
      courseName: "",
      moduleName: "Slides"
    },
    {
      filename: "Lecture01.pdf",
      dirPath: "/course/slides",
      courseId: 10,
      courseName: "",
      moduleName: "Slides"
    },
    {
      filename: "Syllabus.pdf",
      dirPath: "/downloads",
      courseId: 10,
      courseName: "",
      moduleName: "Week 1"
    },
    {
      filename: "Lab01.pdf",
      dirPath: "/course/labs",
      courseId: 20,
      courseName: "",
      moduleName: "Labs"
    }
  ];

  const groups = groupDownloadedFilesByCourseAndModule(
    items,
    [{ id: 10, name: "Operating Systems" }],
    { "20": "Linear Algebra" }
  );

  assert.equal(groups.length, 2);
  assert.equal(groups[0].courseHeading, "Linear Algebra");
  assert.equal(groups[1].courseHeading, "Operating Systems");
  assert.equal(groups[1].subgroups.length, 2);
  assert.deepEqual(countGroupedDownloadFiles(groups), { totalFiles: 3, groupCount: 3 });

  // Course heading match keeps all subgroups
  assert.equal(filterGroupedDownloadsByQuery(groups, "operating").length, 1);
  assert.equal(filterGroupedDownloadsByQuery(groups, "operating")[0].subgroups.length, 2);

  // Subgroup heading match filters to that subgroup
  const slidesOnly = filterGroupedDownloadsByQuery(groups, "slides");
  assert.equal(slidesOnly.length, 1);
  assert.equal(slidesOnly[0].subgroups[0].heading, "Slides");

  // Filename match filters down to matching file
  const labOnly = filterGroupedDownloadsByQuery(groups, "lab01");
  assert.equal(labOnly.length, 1);
  assert.equal(labOnly[0].subgroups[0].files[0].filename, "Lab01.pdf");
});
