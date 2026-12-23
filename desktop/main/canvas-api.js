const auth = require("./auth");

function parseNextLink(linkHeader) {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(",")) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="next"/);
    if (match) return match[1];
  }
  return null;
}

async function fetchPaginated(pathAndQuery) {
  const baseUrl = auth.getBaseUrl();
  if (!baseUrl) {
    throw new Error("Not signed in to Canvas.");
  }

  const items = [];
  let nextUrl = new URL(pathAndQuery, baseUrl).toString();

  while (nextUrl) {
    const res = await fetch(nextUrl, {
      method: "GET",
      headers: auth.getAuthHeaders()
    });

    if (res.status === 401 || res.status === 403) {
      throw new Error("Canvas session expired. Please sign in again.");
    }
    if (!res.ok) {
      throw new Error(`Canvas API returned HTTP ${res.status}.`);
    }

    const page = await res.json();
    if (!Array.isArray(page)) {
      throw new Error("Expected an array response from Canvas API.");
    }
    items.push(...page);

    const candidate = parseNextLink(res.headers.get("Link"));
    if (candidate) {
      const parsed = new URL(candidate, baseUrl);
      nextUrl = parsed.origin === baseUrl ? parsed.toString() : null;
    } else {
      nextUrl = null;
    }
  }

  return items;
}

async function getCourses() {
  const raw = await fetchPaginated("/api/v1/courses?enrollment_state=active&per_page=100");
  return raw
    .filter((c) => c && typeof c.id === "number" && typeof c.name === "string")
    .map((c) => ({
      id: c.id,
      name: c.name,
      course_code: typeof c.course_code === "string" ? c.course_code : ""
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function getCourseFileModules(courseId) {
  const rawModules = await fetchPaginated(
    `/api/v1/courses/${encodeURIComponent(courseId)}/modules?include[]=items&include[]=content_details&per_page=100`
  );

  const result = [];
  for (const mod of rawModules) {
    if (!mod || typeof mod.id !== "number") continue;

    let items = Array.isArray(mod.items) ? mod.items : null;
    const isTruncated =
      !items || (typeof mod.items_count === "number" && items.length < mod.items_count);

    if (isTruncated && typeof mod.items_url === "string" && mod.items_url) {
      const itemsUrl = new URL(mod.items_url);
      itemsUrl.searchParams.set("include[]", "content_details");
      itemsUrl.searchParams.set("per_page", "100");
      items = await fetchPaginated(itemsUrl.pathname + itemsUrl.search);
    }

    const files = (items ?? [])
      .filter((item) => item && item.type === "File")
      .map((item) => ({
        id: item.id,
        title:
          typeof item.title === "string"
            ? item.title
            : `Untitled File #${item.content_id ?? item.id}`,
        url: typeof item.url === "string" ? item.url : "",
        html_url: typeof item.html_url === "string" ? item.html_url : "",
        content_id: item.content_id
      }));

    if (files.length > 0) {
      result.push({
        id: mod.id,
        name: typeof mod.name === "string" ? mod.name : `Untitled Module #${mod.id}`,
        files
      });
    }
  }

  return result;
}

async function getFileMetadata(fileApiUrl) {
  const baseUrl = auth.getBaseUrl();
  if (!baseUrl) {
    throw new Error("Not signed in to Canvas.");
  }

  const resolved = new URL(fileApiUrl, baseUrl);
  if (resolved.origin !== baseUrl) {
    throw new Error("Refusing cross-origin Canvas file metadata URL.");
  }

  const res = await fetch(resolved.toString(), {
    method: "GET",
    headers: auth.getAuthHeaders()
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error("Canvas session expired. Please sign in again.");
  }
  if (!res.ok) {
    throw new Error(`Canvas API returned HTTP ${res.status} for file metadata.`);
  }

  const data = await res.json();
  if (!data?.url) {
    throw new Error("Canvas file metadata did not include a download URL.");
  }

  return {
    url: data.url,
    display_name: typeof data.display_name === "string" ? data.display_name : "",
    content_type:
      typeof data["content-type"] === "string"
        ? data["content-type"]
        : typeof data.content_type === "string"
          ? data.content_type
          : "",
    size: typeof data.size === "number" ? data.size : 0
  };
}

module.exports = {
  getCourses,
  getCourseFileModules,
  getFileMetadata
};

