import { spawnError } from "../ui/toast-ui.js";

export async function runLocalFileAction({ dirPath, filename, mode, onMissing }) {
  const exists = await window.qh.fs.fileExistsInDir(dirPath, filename);
  if (!exists) {
    spawnError(`File not found on disk: ${filename}`);
    if (onMissing) {
      await onMissing();
    }
    return;
  }

  const err =
    mode === "showInFolder"
      ? await window.qh.fs.showFileInDir(dirPath, filename)
      : await window.qh.fs.openFileInDir(dirPath, filename);

  if (err) {
    const prefix = mode === "showInFolder" ? "Could not open folder" : "Could not open file";
    spawnError(`${prefix}: ${err}`);
  }
}
