const CANVAS_URL_PATTERN = "https://*.instructure.com/*";

/**
 * Returns true if at least one *.instructure.com tab is currently open.
 *
 * @returns {Promise<boolean>}
 */
export async function hasCanvasTab() {
  const tabs = await chrome.tabs.query({ url: CANVAS_URL_PATTERN });
  return tabs.length > 0;
}

/**
 * Finds an open *.instructure.com tab to execute API calls against.
 * Prefers an active Canvas tab, otherwise returns the first matching tab.
 * Throws if no Canvas tab is open.
 *
 * @returns {Promise<chrome.tabs.Tab>}
 */
export async function getCanvasTab() {
  const tabs = await chrome.tabs.query({ url: CANVAS_URL_PATTERN });
  if (tabs.length === 0) {
    throw new Error("No Canvas (*.instructure.com) tab is open.");
  }

  return tabs.find((tab) => tab.active) ?? tabs[0];
}

/**
 * Fetches all pages of a Canvas API endpoint inside the tab's MAIN world.
 * Handles Canvas `Link: <...>; rel="next"` pagination automatically.
 *
 * @param {number} tabId
 * @param {string} pathAndQuery - e.g. "/api/v1/courses?enrollment_state=active&per_page=100"
 * @returns {Promise<any[]>}
 */
export async function fetchCanvasPaginated(tabId, pathAndQuery) {
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    args: [pathAndQuery],
    func: async (initialPath) => {
      function parseNextLink(linkHeader) {
        if (!linkHeader) return null;
        for (const part of linkHeader.split(",")) {
          const match = part.match(/<([^>]+)>\s*;\s*rel="next"/);
          if (match) return match[1];
        }
        return null;
      }

      const items = [];
      let nextUrl = new URL(initialPath, window.location.origin).toString();

      try {
        while (nextUrl) {
          const res = await fetch(nextUrl, {
            method: "GET",
            credentials: "same-origin",
            headers: { Accept: "application/json" }
          });

          if (!res.ok) {
            return {
              ok: false,
              error: `Canvas API returned HTTP ${res.status} for ${nextUrl}`
            };
          }

          const page = await res.json();
          if (Array.isArray(page)) {
            items.push(...page);
          } else {
            return {
              ok: false,
              error: "Expected an array response from Canvas API."
            };
          }

          const candidate = parseNextLink(res.headers.get("Link"));
          if (candidate) {
            const parsed = new URL(candidate, window.location.origin);
            nextUrl = parsed.origin === window.location.origin ? parsed.toString() : null;
          } else {
            nextUrl = null;
          }
        }

        return { ok: true, data: items };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err)
        };
      }
    }
  });

  if (!result || !result.ok) {
    throw new Error(result?.error ?? "Canvas API request failed.");
  }

  return result.data;
}

/**
 * Fetches active courses for the current user.
 * Calls GET /api/v1/courses?enrollment_state=active&per_page=100.
 *
 * @returns {Promise<Array<{ id: number, name: string, course_code: string }>>}
 */
export async function fetchActiveCourses() {
  const tab = await getCanvasTab();
  const raw = await fetchCanvasPaginated(
    tab.id,
    "/api/v1/courses?enrollment_state=active&per_page=100"
  );

  return raw
    .filter((course) => course && typeof course.id === "number" && typeof course.name === "string")
    .map((course) => ({
      id: course.id,
      name: course.name,
      course_code: typeof course.course_code === "string" ? course.course_code : ""
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Fetches all modules and their File items for a course, preserving API module order.
 * Calls GET /api/v1/courses/:courseId/modules?include[]=items&include[]=content_details&per_page=100.
 * Follows `module.items_url` if a module's items were truncated.
 * Filters items strictly to `item.type === "File"`.
 *
 * @param {number} courseId
 * @returns {Promise<Array<{ id: number, name: string, files: Array<{ id: number, title: string, url: string, html_url: string, content_id: number }> }>>}
 */
export async function fetchCourseFileModules(courseId) {
  const tab = await getCanvasTab();
  const rawModules = await fetchCanvasPaginated(
    tab.id,
    `/api/v1/courses/${encodeURIComponent(courseId)}/modules?include[]=items&include[]=content_details&per_page=100`
  );

  const result = [];

  for (const mod of rawModules) {
    if (!mod || typeof mod.id !== "number") continue;

    let items = Array.isArray(mod.items) ? mod.items : null;
    const isTruncated =
      !items ||
      (typeof mod.items_count === "number" && items.length < mod.items_count);

    if (isTruncated && typeof mod.items_url === "string" && mod.items_url) {
      const itemsUrl = new URL(mod.items_url);
      itemsUrl.searchParams.set("include[]", "content_details");
      itemsUrl.searchParams.set("per_page", "100");
      items = await fetchCanvasPaginated(tab.id, itemsUrl.pathname + itemsUrl.search);
    }

    const files = (items ?? [])
      .filter((item) => item && item.type === "File")
      .map((item) => ({
        id: item.id,
        title: typeof item.title === "string" ? item.title : `Untitled File #${item.content_id ?? item.id}`,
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

/**
 * Fetches file download metadata from a module item's API `url`.
 * Runs in the Canvas tab's MAIN world so authentication cookies are included.
 *
 * @param {string} fileApiUrl - e.g. item.url from modules response
 * @returns {Promise<{ url: string, display_name: string, content_type: string, size: number }>}
 */
export async function fetchFileMetadata(fileApiUrl) {
  const tab = await getCanvasTab();
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: "MAIN",
    args: [fileApiUrl],
    func: async (targetUrl) => {
      try {
        const resolved = new URL(targetUrl, window.location.origin);
        if (resolved.origin !== window.location.origin) {
          return {
            ok: false,
            error: "Refusing cross-origin Canvas file metadata URL."
          };
        }

        const res = await fetch(resolved.toString(), {
          method: "GET",
          credentials: "same-origin",
          headers: { Accept: "application/json" }
        });

        if (!res.ok) {
          return {
            ok: false,
            error: `Canvas API returned HTTP ${res.status} for file metadata.`
          };
        }

        const data = await res.json();
        return {
          ok: true,
          data: {
            url: typeof data.url === "string" ? data.url : "",
            display_name: typeof data.display_name === "string" ? data.display_name : "",
            content_type:
              typeof data["content-type"] === "string"
                ? data["content-type"]
                : typeof data.content_type === "string"
                  ? data.content_type
                  : "",
            size: typeof data.size === "number" ? data.size : 0
          }
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err)
        };
      }
    }
  });

  if (!result || !result.ok) {
    throw new Error(result?.error ?? "Failed to fetch file metadata.");
  }

  if (!result.data.url) {
    throw new Error("Canvas file metadata did not include a download URL.");
  }

  return result.data;
}

