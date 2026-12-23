import { createOrganizeEditorView } from "./organize-editor.js";
import { createOrganizeImportView } from "./organize-import.js";
import { createOrganizeListView } from "./organize-list.js";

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

  const listView = createOrganizeListView(listScreen, {
    ...ctx,
    onAddRule() {
      editorView.openForCreate();
      showOnly(editorScreen);
    },
    onEditRule(rule) {
      editorView.openForEdit(rule);
      showOnly(editorScreen);
    },
    onImportRules(pendingRules) {
      importView.openForImport(pendingRules);
      showOnly(importScreen);
    }
  });

  const editorView = createOrganizeEditorView(editorScreen, {
    getCourses: ctx.getCourses,
    getRules: ctx.getRules,
    async onSaved() {
      await ctx.onRulesChanged();
      showOnly(listScreen);
    },
    onCancel() {
      showOnly(listScreen);
    }
  });

  const importView = createOrganizeImportView(importScreen, {
    getCourses: ctx.getCourses,
    getRules: ctx.getRules,
    async onDone() {
      await ctx.onRulesChanged();
      showOnly(listScreen);
    }
  });

  return {
    refresh() {
      listView.refresh();
      editorView.refreshCourses();
    },
    showMissingDirReview(missingRules) {
      if (!missingRules || missingRules.length === 0) return;
      importView.openForMissingReview(missingRules);
      showOnly(importScreen);
    },
    focusFind(initialKey = "") {
      if (listScreen.hidden) return false;
      return listView.focusSearch(initialKey);
    }
  };
}

