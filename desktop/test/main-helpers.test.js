const assert = require("node:assert/strict");
const fsp = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { writeJsonAtomic } = require("../main/helpers/atomic-file");
const {
  ensureFileExtension,
  getFileExtension,
  getFilenameFromDisposition,
  getInstanceDirKey,
  getProfilePartition,
  normalizeUserId,
  resolveDownloadFilename,
  resolvePathInsideDir,
  resolvePinnedUserDataPath,
  resolveProfileDir,
  resolveSafeTarget,
  sanitizeFilename
} = require("../main/helpers/file-paths");
const {
  assertHttpUrl,
  buildCookieHeader,
  normalizeCanvasUrl,
  parseNextLink
} = require("../main/helpers/url-utils");

test("getFileExtension extracts lowercase extensions and ignores dotfiles/invalid", () => {
  assert.equal(getFileExtension("Lecture 01.PDF"), ".pdf");
  assert.equal(getFileExtension("/tmp/archive.tar.gz"), ".gz");
  assert.equal(getFileExtension(".gitignore"), "");
  assert.equal(getFileExtension("trailing."), "");
  assert.equal(getFileExtension(null), "");
});

test("getFilenameFromDisposition parses RFC 5987 UTF-8 and quoted filenames", () => {
  assert.equal(
    getFilenameFromDisposition("attachment; filename*=UTF-8''Lecture%201.pdf"),
    "Lecture 1.pdf"
  );
  assert.equal(
    getFilenameFromDisposition('attachment; filename="Slides Week 2.pptx"'),
    "Slides Week 2.pptx"
  );
  assert.equal(getFilenameFromDisposition("inline"), "");
});

test("ensureFileExtension and resolveDownloadFilename append missing extensions safely", () => {
  assert.equal(ensureFileExtension("Week 1 Notes", "notes.pdf"), "Week 1 Notes.pdf");
  assert.equal(ensureFileExtension("Week 1 Notes.PDF", "notes.pdf"), "Week 1 Notes.PDF");

  assert.equal(
    resolveDownloadFilename("Homework 1", "", 'attachment; filename="hw1.zip"'),
    "Homework 1.zip"
  );
  assert.equal(
    resolveDownloadFilename("A/B:C", "doc.pdf", null),
    "A_B_C.pdf"
  );
});

test("sanitizeFilename and path resolvers guard against traversal and illegal chars", () => {
  assert.equal(sanitizeFilename(".."), "download");
  assert.equal(sanitizeFilename("a/b\\c:d*e?f.txt"), "a_b_c_d_e_f.txt");

  const baseDir = path.resolve("/tmp/qh-test-dir");
  assert.equal(
    resolveSafeTarget(baseDir, "../secret.pdf"),
    path.join(baseDir, ".._secret.pdf")
  );
  assert.equal(
    resolvePathInsideDir(baseDir, "Lecture 1.pdf"),
    path.join(baseDir, "Lecture 1.pdf")
  );
  assert.throws(() => resolvePathInsideDir(baseDir, "../secret.pdf"), /separators/);
  assert.throws(() => resolvePathInsideDir(baseDir, ".."), /separators/);
});

test("resolvePinnedUserDataPath pins platform directories", () => {
  assert.equal(
    resolvePinnedUserDataPath({
      platform: "linux",
      env: { XDG_CONFIG_HOME: "/custom/cfg" },
      homedir: "/home/alice",
      fallbackPath: "/fallback"
    }),
    path.join("/custom/cfg", "quickhandout")
  );
  assert.equal(
    resolvePinnedUserDataPath({
      platform: "darwin",
      env: {},
      homedir: "/Users/alice",
      fallbackPath: "/fallback"
    }),
    path.join("/Users/alice", "Library", "Application Support", "QuickHandout")
  );
});

test("url-utils validates URLs, cookies, and pagination Link headers", () => {
  assert.equal(normalizeCanvasUrl("school.instructure.com/courses/1"), "https://school.instructure.com");
  assert.throws(() => normalizeCanvasUrl("   "), /Enter your Canvas URL/);
  assert.throws(() => assertHttpUrl("file:///etc/passwd"), /Refusing to open non-HTTP/);
  assert.equal(assertHttpUrl("https://school.instructure.com/files/1"), "https://school.instructure.com/files/1");

  assert.equal(
    buildCookieHeader([
      { name: "canvas_session", value: "abc" },
      { name: "_csrf_token", value: "xyz" }
    ]),
    "canvas_session=abc; _csrf_token=xyz"
  );

  const link = '<https://school.instructure.com/api/v1/courses?page=2>; rel="next", <https://school.instructure.com/api/v1/courses?page=1>; rel="current"';
  assert.equal(parseNextLink(link), "https://school.instructure.com/api/v1/courses?page=2");
  assert.equal(parseNextLink(""), null);
});

test("writeJsonAtomic writes formatted JSON without leaving temp files", async () => {
  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "qh-atomic-"));
  try {
    const target = path.join(tmpDir, "nested", "rules.json");
    await writeJsonAtomic(target, [{ id: "r1", name: "Slides" }], { spaces: 2 });
    const raw = await fsp.readFile(target, "utf8");
    assert.deepEqual(JSON.parse(raw), [{ id: "r1", name: "Slides" }]);
    const siblings = await fsp.readdir(path.dirname(target));
    assert.deepEqual(siblings, ["rules.json"]);
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true });
  }
});

test("profile path and partition helpers isolate instances and users safely", () => {
  const keyA = getInstanceDirKey("https://school.instructure.com");
  const keyA2 = getInstanceDirKey("school.instructure.com/courses/42");
  const keyHttp = getInstanceDirKey("http://school.instructure.com");
  const keyPort = getInstanceDirKey("http://localhost:3000/login");

  assert.equal(keyA, keyA2);
  assert.match(keyA, /^school\.instructure\.com_[0-9a-f]{8}$/);
  assert.notEqual(keyA, keyHttp);
  assert.match(keyPort, /^localhost_3000_[0-9a-f]{8}$/);

  assert.equal(normalizeUserId(12345), 12345);
  assert.equal(normalizeUserId("12345"), 12345);
  assert.throws(() => normalizeUserId(0), /Invalid Canvas user ID/);
  assert.throws(() => normalizeUserId(-5), /Invalid Canvas user ID/);
  assert.throws(() => normalizeUserId("../1"), /Invalid Canvas user ID/);
  assert.throws(() => normalizeUserId(null), /Invalid Canvas user ID/);

  const userDataDir = path.resolve("/tmp/qh-userdata");
  const profileDir = resolveProfileDir(userDataDir, {
    instanceUrl: "https://school.instructure.com",
    userId: 987
  });
  assert.equal(profileDir, path.join(userDataDir, "profiles", keyA, "987"));
  assert.throws(
    () => resolveProfileDir(userDataDir, { instanceUrl: "https://school.instructure.com", userId: "../etc" }),
    /Invalid Canvas user ID/
  );

  const part1 = getProfilePartition({ instanceUrl: "https://school.instructure.com", userId: 1 });
  const part2 = getProfilePartition({ instanceUrl: "https://school.instructure.com", userId: 2 });
  const partOtherHost = getProfilePartition({ instanceUrl: "https://other.instructure.com", userId: 1 });
  assert.match(part1, /^persist:canvas_[0-9a-f]{16}$/);
  assert.notEqual(part1, part2);
  assert.notEqual(part1, partOtherHost);
});
