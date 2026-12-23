import { createOrganizeEditorView } from "./organize-editor.js";
import { createOrganizeListView } from "./organize-list.js";

/**
 * Coordinates switching between the Existing Filters list screen and the
 * Filter Adder / Editor screen inside #panel-organize.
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

  container.append(listScreen, editorScreen);

  function showList() {
    editorScreen.hidden = true;
    listScreen.hidden = false;
    listView.refresh();
  }

  function showEditor() {
    listScreen.hidden = true;
    editorScreen.hidden = false;
  }

  const listView = createOrganizeListView(listScreen, {
    ...ctx,
    onAddFilter() {
      editorView.openForCreate();
      showEditor();
    },
    onEditFilter(filter) {
      editorView.openForEdit(filter);
      showEditor();
    }
  });

  const editorView = createOrganizeEditorView(editorScreen, {
    getCourses: ctx.getCourses,
    getHandlesById: ctx.getHandlesById,
    async onSaved() {
      await ctx.onFiltersChanged();
      showList();
    },
    onCancel() {
      showList();
    }
  });

  return {
    refresh() {
      listView.refresh();
      editorView.refreshCourses();
    },
    showMissingDirReview(missingFilters) {
      showList();
      listView.showMissingDirReview(missingFilters);
    }
  };
}
