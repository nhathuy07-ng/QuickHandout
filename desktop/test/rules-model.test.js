const assert = require("node:assert/strict");
const test = require("node:test");

test("rules-model handles CRUD, validation, search, export, import, and missing-folder fixes", async () => {
  const {
    applyMissingFolderFixesToRules,
    buildDownloadDropdownGroups,
    createRuleInList,
    deduplicateRuleName,
    filterRulesByQuery,
    mergeImportedRules,
    parseImportedRulesJson,
    removeRuleFromList,
    serializeRulesForExport,
    updateRuleInList,
    validateEditedRuleDraft,
    validateNewRuleDraft
  } = await import("../renderer/core/rules-model.js");

  const used = new Set(["slides"]);
  assert.equal(deduplicateRuleName("Slides", used), "Slides (2)");
  assert.equal(deduplicateRuleName("Slides", used), "Slides (3)");

  // Validation differentiates new rules (folder required) vs edited rules (incomplete folder allowed)
  assert.equal(
    validateNewRuleDraft({
      name: "Slides",
      courseId: 10,
      filterType: "endsWith",
      filterValue: ".pdf",
      folderPath: null
    }).valid,
    false
  );
  assert.equal(
    validateEditedRuleDraft({
      name: "Slides",
      courseId: 10,
      filterType: "endsWith",
      filterValue: ".pdf",
      folderPath: null
    }).valid,
    true
  );

  let seq = 0;
  const nextId = () => `id-${++seq}`;

  const created1 = createRuleInList(
    {
      name: "Slides",
      courseId: 10,
      filterType: "endsWith",
      filterValue: ".pdf",
      folderPath: "/tmp/slides",
      folderName: "slides"
    },
    [],
    nextId
  );
  const created2 = createRuleInList(
    {
      name: "Slides",
      courseId: 10,
      filterType: "startsWith",
      filterValue: "Lec",
      folderPath: "/tmp/lec",
      folderName: "lec"
    },
    created1.nextRules,
    nextId
  );
  assert.equal(created2.rule.name, "Slides (2)");

  const updated = updateRuleInList(
    created1.rule.id,
    {
      name: "Slides",
      courseId: 10,
      filterType: "contains",
      filterValue: "Deck",
      folderPath: "/tmp/slides",
      folderName: "slides"
    },
    created2.nextRules
  );
  assert.equal(updated.rule.name, "Slides");

  const courses = [{ id: 10, name: "Operating Systems", course_code: "CS-401" }];
  assert.equal(filterRulesByQuery(updated.nextRules, courses, "operating").length, 2);
  assert.equal(filterRulesByQuery(updated.nextRules, courses, "starts with").length, 1);

  const dropdownGroups = buildDownloadDropdownGroups(courses, updated.nextRules, "");
  assert.equal(dropdownGroups.length, 2);
  assert.equal(dropdownGroups[0].heading, "Courses");
  assert.equal(dropdownGroups[1].heading, "Save rules");

  // Export omits folderPath/folderName; import restores pending rules with null folders
  const exported = serializeRulesForExport(updated.nextRules);
  assert.equal("folderPath" in exported.filters[0], false);

  const importedPending = parseImportedRulesJson(JSON.stringify(exported), nextId);
  assert.equal(importedPending.length, 2);
  assert.equal(importedPending[0].folderPath, null);

  const importStaged = new Map([
    [importedPending[0].id, { action: "pick", dir: { path: "/new/dir", name: "dir" } }],
    [importedPending[1].id, { action: "remove", dir: null }]
  ]);
  const merged = mergeImportedRules(updated.nextRules, importedPending, importStaged, {
    eraseExisting: false,
    idGenerator: nextId
  });
  assert.equal(merged.length, 3);
  assert.equal(merged[2].name, "Slides (3)");
  assert.equal(merged[2].folderPath, "/new/dir");

  // Missing-folder fixes update picked folders, clear kept-null folders, and remove marked rules
  const missingStaged = new Map([
    [merged[0].id, { action: "keep-null", dir: null }],
    [merged[1].id, { action: "remove", dir: null }]
  ]);
  const fixed = applyMissingFolderFixesToRules(merged, [merged[0], merged[1]], missingStaged);
  assert.equal(fixed.length, 2);
  assert.equal(fixed[0].folderPath, null);
  assert.equal(fixed[1].folderPath, "/new/dir");

  assert.equal(removeRuleFromList(fixed[0].id, fixed).length, 1);
});

test("prepareRuleListViewData, prepareReviewRuleItems, and computeRulePreviewData build pure view models", async () => {
  const {
    computeRulePreviewData,
    prepareReviewRuleItems,
    prepareRuleListViewData
  } = await import("../renderer/core/rules-model.js");

  const courses = [{ id: 10, name: "Operating Systems", course_code: "CS-401" }];
  const rules = [
    {
      id: "r1",
      name: "Slides",
      courseId: 10,
      filterType: "endsWith",
      filterValue: ".pdf",
      folderPath: "/tmp/slides"
    },
    {
      id: "r2",
      name: "Unset Rule",
      courseId: 99,
      filterType: "startsWith",
      filterValue: "Lab",
      folderPath: null
    }
  ];

  const listView = prepareRuleListViewData(rules, courses, "");
  assert.equal(listView.items.length, 2);
  assert.equal(listView.items[0].titleText, "Slides — Operating Systems");
  assert.equal(listView.items[0].isComplete, true);
  assert.equal(listView.items[1].folderText, "Incomplete (no folder)");
  assert.equal(listView.counterText, "2 rules");

  const reviewItems = prepareReviewRuleItems(
    rules,
    courses,
    new Map([["r1", { action: "remove", dir: null }]])
  );
  assert.equal(reviewItems[0].entry.action, "remove");
  assert.equal(reviewItems[1].entry.action, "keep-null");

  const previewValid = computeRulePreviewData(
    [{ title: "Lec1.pdf" }, { title: "Notes.txt" }],
    "endsWith",
    ".pdf"
  );
  assert.equal(previewValid.headingText, "Matching preview (1/2)");
  assert.equal(previewValid.formError, null);
  assert.equal(previewValid.rows[0].isMatch, true);
  assert.equal(previewValid.rows[1].isMatch, false);

  const previewInvalid = computeRulePreviewData([{ title: "Lec1.pdf" }], "regex", "[bad");
  assert.equal(previewInvalid.headingText, "Matching preview");
  assert.equal(Boolean(previewInvalid.formError), true);
});
