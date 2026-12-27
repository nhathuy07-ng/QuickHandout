export function updateFolderReviewRowStatus(statusEl, entry, removedLabel) {
  if (entry.action === "pick" && entry.dir) {
    statusEl.textContent = `Pending: ${entry.dir.path}`;
    statusEl.classList.remove("is-incomplete");
    return;
  }

  if (entry.action === "remove") {
    statusEl.textContent = removedLabel;
    statusEl.classList.add("is-incomplete");
    return;
  }

  statusEl.textContent = "Pending: Keep without folder";
  statusEl.classList.add("is-incomplete");
}

export function buildFolderReviewRow({
  titleText,
  conditionText,
  entry,
  removedLabel,
  onPickFolder,
  onKeepWithoutFolder,
  onRemove
}) {
  const li = document.createElement("li");
  li.className = "review-item";

  const metaEl = document.createElement("div");
  metaEl.className = "filter-item-info";

  const nameEl = document.createElement("div");
  nameEl.className = "filter-item-course";
  nameEl.textContent = titleText;

  const ruleEl = document.createElement("div");
  ruleEl.className = "filter-item-rule";
  ruleEl.textContent = conditionText;

  const statusEl = document.createElement("div");
  statusEl.className = "filter-item-folder is-incomplete";
  updateFolderReviewRowStatus(statusEl, entry, removedLabel);

  metaEl.append(nameEl, ruleEl, statusEl);

  const controlsEl = document.createElement("div");
  controlsEl.className = "review-controls";

  const chooseBtn = document.createElement("button");
  chooseBtn.type = "button";
  chooseBtn.className = "btn btn-sm";
  chooseBtn.textContent = "Save to folder";
  chooseBtn.addEventListener("click", () => {
    onPickFolder(statusEl);
  });

  const keepBtn = document.createElement("button");
  keepBtn.type = "button";
  keepBtn.className = "btn btn-sm";
  keepBtn.textContent = "Take no action";
  keepBtn.addEventListener("click", () => {
    onKeepWithoutFolder(statusEl);
  });

  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "btn btn-sm";
  removeBtn.textContent = "Remove";
  removeBtn.addEventListener("click", () => {
    onRemove(statusEl);
  });

  controlsEl.append(chooseBtn, keepBtn, removeBtn);
  li.append(metaEl, controlsEl);
  return li;
}
