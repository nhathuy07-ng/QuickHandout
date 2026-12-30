const assert = require("node:assert/strict");
const test = require("node:test");

test("filter-matcher validates filters, matches a defined rule, and lists all matching complete rules", async () => {
  const {
    isRuleComplete,
    listRulesMatchingCourseFile,
    matchRule,
    testFilterMatch,
    validateFilter
  } = await import("../renderer/core/filter-matcher.js");

  assert.equal(validateFilter("unknown", "abc").valid, false);
  assert.equal(validateFilter("contains", "   ").valid, false);
  assert.equal(validateFilter("regex", "[unclosed").valid, false);
  assert.equal(validateFilter("regex", "^Week\\s+\\d+").valid, true);
  assert.equal(validateFilter("allFiles", "").valid, true);

  assert.equal(isRuleComplete({ folderPath: "/home/user/slides" }), true);
  assert.equal(isRuleComplete({ folderPath: null }), false);

  assert.equal(
    testFilterMatch({ filterType: "startsWith", filterValue: "lec" }, "Lecture 01.pdf"),
    true
  );
  assert.equal(
    testFilterMatch({ filterType: "endsWith", filterValue: ".PPTX" }, "deck.pptx"),
    true
  );

  const rules = [
    {
      id: "r1",
      name: "All PDFs",
      courseId: 101,
      filterType: "endsWith",
      filterValue: ".pdf",
      folderPath: "/course/pdfs"
    },
    {
      id: "r2",
      name: "Labs",
      courseId: 101,
      filterType: "startsWith",
      filterValue: "Lab",
      folderPath: "/course/labs"
    },
    {
      id: "r3",
      name: "Incomplete rule",
      courseId: 101,
      filterType: "startsWith",
      filterValue: "Lab",
      folderPath: null
    }
  ];

  assert.equal(matchRule(101, "Lab 1.pdf", rules[0]), true);
  assert.equal(matchRule(101, "Lab 1.pdf", rules[1]), true);
  assert.equal(matchRule(101, "Syllabus.pdf", rules[1]), false);
  assert.equal(matchRule(999, "Lab 1.pdf", rules[0]), false);
  assert.equal(matchRule(101, "Lab 1.pdf", undefined), false);

  assert.deepEqual(
    listRulesMatchingCourseFile(101, "Lab 1.pdf", rules).map((r) => r.id),
    ["r1", "r2"]
  );
  assert.deepEqual(
    listRulesMatchingCourseFile(101, "Syllabus.pdf", rules).map((r) => r.id),
    ["r1"]
  );
  assert.deepEqual(listRulesMatchingCourseFile(999, "Lab 1.pdf", rules), []);
  assert.deepEqual(listRulesMatchingCourseFile(101, "Readme.txt", rules), []);
});
