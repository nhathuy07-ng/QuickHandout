const assert = require("node:assert/strict");
const test = require("node:test");

test("courses-model formats names and filters courses/modules", async () => {
  const {
    collectCourseRuleDirectories,
    filterCoursesByQuery,
    filterModulesBySearchQuery,
    filterModulesForRule,
    formatCourseName
  } = await import("../renderer/core/courses-model.js");

  const courses = [
    { id: 10, name: "Operating Systems", course_code: "CS-401" },
    { id: 20, name: "Linear Algebra", course_code: "MATH-201" }
  ];

  assert.equal(formatCourseName(10, courses), "Operating Systems");
  assert.equal(formatCourseName(99, courses), "Unknown course #99");
  assert.equal(formatCourseName(99, [], { "99": "Cached Course" }), "Cached Course");

  assert.equal(filterCoursesByQuery(courses, "math").length, 1);
  assert.equal(filterCoursesByQuery(courses, "10")[0].id, 10);

  const modules = [
    {
      id: 1,
      name: "Week 1 - Intro",
      files: [
        { id: 100, title: "Lecture01.pdf" },
        { id: 101, title: "Syllabus.docx" }
      ]
    },
    {
      id: 2,
      name: "Labs",
      files: [{ id: 102, title: "Lab01.pdf" }]
    }
  ];

  const pdfRule = { courseId: 10, filterType: "endsWith", filterValue: ".pdf" };
  const ruleModules = filterModulesForRule(modules, pdfRule);
  assert.equal(ruleModules.length, 2);
  assert.equal(ruleModules[0].files.length, 1);

  // Module title match retains all files in that module
  const introSearch = filterModulesBySearchQuery(modules, "week 1");
  assert.equal(introSearch.length, 1);
  assert.equal(introSearch[0].files.length, 2);

  // File title match filters individual files
  const labSearch = filterModulesBySearchQuery(modules, "lab01");
  assert.equal(labSearch.length, 1);
  assert.equal(labSearch[0].files[0].title, "Lab01.pdf");

  const dirs = collectCourseRuleDirectories(10, [
    { id: "a", courseId: 10, folderPath: "/dir/one" },
    { id: "b", courseId: 10, folderPath: "/dir/one" },
    { id: "c", courseId: 10, folderPath: null },
    { id: "d", courseId: 20, folderPath: "/dir/two" }
  ]);
  assert.deepEqual(dirs, ["/dir/one"]);
});
