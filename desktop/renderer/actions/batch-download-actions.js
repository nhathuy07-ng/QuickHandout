import { appState } from "../state/app-state.js";

let pendingExitPrompt = null;
let exitPromptHandlersRegistered = false;

function applyBatchCancelDecision(batch, decision, onUiUpdate) {
  if (!batch) return;
  batch.decision = decision;
  batch.cancelRequested = true;
  if (typeof onUiUpdate === "function") {
    onUiUpdate();
  }
  if (batch.activeRequestId) {
    window.qh.fs.cancelDownload(batch.activeRequestId).catch(() => {});
  }
}

export function registerBatchExitPromptHandlers() {
  if (exitPromptHandlersRegistered) return;
  exitPromptHandlersRegistered = true;

  window.qh.batch.onExitPromptOpened(() => {
    const batch = appState.courseFiles.batch;
    if (!batch || batch.promptPromise) return;

    let resolvePrompt = null;
    const promise = new Promise((resolve) => {
      resolvePrompt = resolve;
    });
    batch.promptPromise = promise;
    pendingExitPrompt = { batchId: batch.id, resolve: resolvePrompt };
  });

  window.qh.batch.onExitPromptResult((decision) => {
    const batch = appState.courseFiles.batch;
    const pending = pendingExitPrompt;
    pendingExitPrompt = null;

    if (batch && pending && pending.batchId === batch.id) {
      batch.promptPromise = null;
      if (decision === "keep" || decision === "discard") {
        applyBatchCancelDecision(batch, decision, batch.onUiUpdate);
      }
      pending.resolve(decision);
    } else if (pending) {
      pending.resolve(decision);
    }
  });
}

export async function promptCancelActiveBatch(batch, onUiUpdate) {
  if (!batch || batch.cancelRequested || batch.promptPromise) return;

  const promptPromise = window.qh.batch.promptCancel();
  batch.promptPromise = promptPromise;

  try {
    const decision = await promptPromise;
    if (batch.promptPromise === promptPromise) {
      batch.promptPromise = null;
    }
    if (decision === "keep" || decision === "discard") {
      applyBatchCancelDecision(batch, decision, onUiUpdate);
    }
  } catch {
    if (batch.promptPromise === promptPromise) {
      batch.promptPromise = null;
    }
  }
}

export function abortActiveBatchImmediately(batch) {
  if (!batch || batch.cancelRequested) return;
  applyBatchCancelDecision(batch, "discard", null);

  if (pendingExitPrompt && pendingExitPrompt.batchId === batch.id) {
    const pending = pendingExitPrompt;
    pendingExitPrompt = null;
    batch.promptPromise = null;
    pending.resolve("discard");
  }
}

export async function executeStagedBatchDownload({
  rule,
  files,
  batch,
  onProgress,
  onUiUpdate
}) {
  batch.onUiUpdate = onUiUpdate;

  const { batchKey, stagingDir } = await window.qh.batch.createStaging(String(batch.id));
  let finalized = false;
  let succeeded = 0;
  let failed = 0;

  try {
    for (let i = 0; i < files.length; i++) {
      if (batch.cancelRequested || appState.courseFiles.batch?.id !== batch.id) {
        break;
      }

      const file = files[i];
      const requestId = `batch-${batch.id}-${i}`;
      batch.activeRequestId = requestId;

      try {
        const res = await window.qh.fs.downloadToDir({
          fileApiUrl: file.url,
          title: file.title,
          dirPath: stagingDir,
          requestId
        });
        batch.activeRequestId = null;
        if (res?.cancelled || batch.cancelRequested) {
          break;
        }
        succeeded++;
      } catch {
        batch.activeRequestId = null;
        if (batch.cancelRequested) {
          break;
        }
        failed++;
      }

      batch.completed = succeeded + failed;
      if (typeof onProgress === "function") {
        onProgress();
      }
    }

    // Defer committing or discarding until any open cancel/exit dialog is dismissed.
    while (batch.promptPromise) {
      await batch.promptPromise;
    }

    const shouldDiscard =
      batch.decision === "discard" || appState.courseFiles.batch?.id !== batch.id;

    if (shouldDiscard) {
      await window.qh.batch.discardStaging(batchKey);
      finalized = true;
      return { succeeded, failed, decision: "discard", movedCount: 0 };
    }

    const { movedCount } = await window.qh.batch.commitStaging(batchKey, rule.folderPath);
    finalized = true;
    return {
      succeeded,
      failed,
      decision: batch.decision === "keep" ? "keep" : "completed",
      movedCount
    };
  } finally {
    if (!finalized) {
      await window.qh.batch.discardStaging(batchKey).catch(() => {});
    }
  }
}
