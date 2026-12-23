import { createOrganizeEditorView } from "./organize-editor.js";
import { createOrganizeImportView } from "./organize-import.js";
import { createOrganizeListView } from "./organize-list.js";

/**
 * Coordinates switching between the Existing Filters list screen, the Filter
 * Adder / Editor screen, and the Import Filters screen inside #panel-organize.
 *
 * @param {HTMLElement} container - #panel-organize
 * @param {object} ctx
 * @param {() => object[]} ctx.getCourses
 * @param {() => object[]} ctx.getFilters
 * @param {() => Map<string, object>} ctx.getHandlesById
 * @param {() => Promise<void>} ctx.onFiltersChanged
 * @returns {{ refresh: () => void, showMissingDirReview: (missingFilters: object[]) => void }}
 */
export function initOrganizeTab(container, ctx) {
  container.textContent = "";

  const listScreen = document.createElement("div");
  listScreen.className = "organize-screen";

  const editorScreen = document.createElement("div");
  editorScreen.className = "organize-screen";
  editorScreen.hidden = true;

  const importScreen = document.createElement("div");
  importScreen.className = "organize-screen";
  importScreen.hidden = true;

  container.append(listScreen, editorScreen, importScreen);

  function showOnly(target) {
    listScreen.hidden = target !== listScreen;
    editorScreen.hidden = target !== editorScreen;
    importScreen.hidden = target !== importScreen;
  }

  function showList() {
    showOnly(listScreen);
    listView.refresh();
  }

  const listView = createOrganizeListView(listScreen, {
    ...ctx,
    onAddFilter() {
      editorView.openForCreate();
      showOnly(editorScreen);
    },
    onEditFilter(filter) {
      editorView.openForEdit(filter);
      showOnly(editorScreen);
    },
    onImportFilters(pendingFilters) {
      importView.openForImport(pendingFilters);
      showOnly(importScreen);
    }
  });

  const editorView = createOrganizeEditorView(editorScreen, {
    getCourses: ctx.getCourses,
    getFilters: ctx.getFilters,
    getHandlesById: ctx.getHandlesById,
    async onSaved() {
      await ctx.onFiltersChanged();
      showList();
    },
    onCancel() {
      showList();
    }
  });

  const importView = createOrganizeImportView(importScreen, {
    getCourses: ctx.getCourses,
    getFilters: ctx.getFilters,
    async onDone() {
      await ctx.onFiltersChanged();
      showList();
    }
  });

  return {
    refresh() {
      listView.refresh();
      editorView.refreshCourses();
    },
    showMissingDirReview(missingFilters) {
      if (!missingFilters || missingFilters.length === 0) return;
      importView.openForMissingReview(missingFilters);
      showOnly(importScreen);
    },
    focusFind(initialKey = "") {
      if (listScreen.hidden) return false;
      return listView.focusSearch(initialKey);
    }
  };
}
