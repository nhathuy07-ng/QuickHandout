export function createModuleSectionElement(moduleName, rowEls) {
  const sectionEl = document.createElement("section");
  sectionEl.className = "module-section";

  const headingEl = document.createElement("h4");
  headingEl.className = "module-heading";
  headingEl.textContent = moduleName;
  sectionEl.append(headingEl);

  const listEl = document.createElement("ul");
  listEl.className = "module-files";
  listEl.append(...rowEls);
  sectionEl.append(listEl);

  return sectionEl;
}

export function createFileRowElement(
  file,
  actionButtons,
  { destinationRule = null, onOpenExternalUrl } = {}
) {
  const infoEl = document.createElement("div");
  infoEl.className = "file-info";

  const nameEl = document.createElement(file.html_url ? "a" : "span");
  nameEl.className = file.html_url ? "file-name file-link" : "file-name";
  nameEl.textContent = file.title;
  nameEl.title = file.html_url || file.title;

  if (file.html_url && onOpenExternalUrl) {
    nameEl.href = file.html_url;
    nameEl.addEventListener("click", (e) => {
      e.preventDefault();
      onOpenExternalUrl(file.html_url);
    });
  }

  infoEl.append(nameEl);

  if (destinationRule) {
    const destEl = document.createElement("span");
    destEl.className = "file-dest";
    destEl.textContent = destinationRule.name;
    destEl.title = `Folder: ${destinationRule.folderPath}`;
    infoEl.append(destEl);
  }

  const actionsEl = document.createElement("div");
  actionsEl.className = "file-actions";
  actionsEl.append(...actionButtons);

  const rowEl = document.createElement("li");
  rowEl.className = "file-row";
  rowEl.append(infoEl, actionsEl);
  return rowEl;
}
