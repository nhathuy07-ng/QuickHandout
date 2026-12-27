export function renderOrganizeActiveScreen(organizeTabUi, screenName) {
  organizeTabUi.listScreenEl.hidden = screenName !== "list";
  organizeTabUi.editorScreenEl.hidden = screenName !== "editor";
  organizeTabUi.importScreenEl.hidden = screenName !== "import";
}

export function buildOrganizeTabUi(containerEl) {
  containerEl.textContent = "";

  const listScreenEl = document.createElement("div");
  listScreenEl.className = "organize-screen";

  const editorScreenEl = document.createElement("div");
  editorScreenEl.className = "organize-screen";
  editorScreenEl.hidden = true;

  const importScreenEl = document.createElement("div");
  importScreenEl.className = "organize-screen";
  importScreenEl.hidden = true;

  containerEl.append(listScreenEl, editorScreenEl, importScreenEl);

  return {
    containerEl,
    listScreenEl,
    editorScreenEl,
    importScreenEl
  };
}
