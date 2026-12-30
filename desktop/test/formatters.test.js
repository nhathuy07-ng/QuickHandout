const assert = require("node:assert/strict");
const test = require("node:test");

test("formatters format errors, counters, and middle-truncated rule popover labels", async () => {
  const {
    formatFileListCounter,
    formatRuleListCounter,
    formatRulePopoverOptionLabel,
    getErrorMessage,
    pluralize,
    truncateMiddle
  } = await import("../renderer/core/formatters.js");

  assert.equal(getErrorMessage(new Error("Network down")), "Network down");
  assert.equal(getErrorMessage("Bad input"), "Bad input");
  assert.equal(getErrorMessage(null, "Fallback"), "Fallback");

  assert.equal(pluralize(1, "file"), "1 file");
  assert.equal(pluralize(3, "file"), "3 files");

  assert.equal(formatFileListCounter(1, 1), "1 file (1 module)");
  assert.equal(formatFileListCounter(5, 2), "5 files (2 modules)");

  assert.equal(formatRuleListCounter(0, 0, false), "0 rules");
  assert.equal(formatRuleListCounter(1, 1, false), "1 rule");
  assert.equal(formatRuleListCounter(2, 5, true), "2 of 5 rules");

  assert.equal(truncateMiddle("/short/path", 20), "/short/path");
  const truncated = truncateMiddle("/home/huyn/Documents/Courses/CS101/LectureSlides", 24);
  assert.equal(truncated.length, 24);
  assert.equal(truncated.includes("…"), true);
  assert.equal(truncated.startsWith("/home/huyn/D"), true);
  assert.equal(truncated.endsWith("ctureSlides"), true);

  const label = formatRulePopoverOptionLabel(
    { name: "Slides", folderPath: "/home/huyn/Documents/Courses/CS101/LectureSlides" },
    20
  );
  assert.equal(label, "Slides (/home/huyn…ureSlides)");
});
