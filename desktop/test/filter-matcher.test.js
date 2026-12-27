const assert = require("node:assert/strict");
const test = require("node:test");

test("filter-matcher validates filters and evaluates last-matching-complete-rule semantics", async () => {
  const {
    isRuleComplete,
    matchRule,
    testFilterMatch,
    validateFilter
  } = await import("../renderer/core/filter-matcher.js");

  assert.equal(validateFilter("unknown", "abc").valid, false);
  assert.equal(validateFilter("contains", "   ").valid, false);
  assert.equal(validateFilter("regex", "[unclosed").valid, false);
  assert.equal(validateFilter("regex", "^Week\\s+\\d+").valid, true);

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
      name: "Labs (override)",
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

  assert.equal(matchRule(101, "Lab 1.pdf", rules)?.id, "r2");
  assert.equal(matchRule(101, "Syllabus.pdf", rules)?.id, "r1");
  assert.equal(matchRule(999, "Lab 1.pdf", rules), null);
});
