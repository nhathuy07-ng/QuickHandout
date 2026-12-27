function assertHttpUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Refusing to open non-HTTP(S) URL.");
  }
  return parsed.toString();
}

function normalizeCanvasUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new Error("Enter your Canvas URL (e.g. https://school.instructure.com).");
  }
  const trimmed = rawUrl.trim();
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const parsed = new URL(withScheme);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Canvas URL must use https:// or http://.");
  }
  return parsed.origin;
}

function buildCookieHeader(cookies) {
  if (!Array.isArray(cookies) || cookies.length === 0) return "";
  return cookies.map((c) => `${c.name}=${c.value}`).join("; ");
}

function parseNextLink(linkHeader) {
  if (typeof linkHeader !== "string" || !linkHeader) return null;
  for (const part of linkHeader.split(",")) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="next"/);
    if (match) return match[1];
  }
  return null;
}

module.exports = {
  assertHttpUrl,
  normalizeCanvasUrl,
  buildCookieHeader,
  parseNextLink
};
