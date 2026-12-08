import {
  encodeInstallations,
  type Installation,
  InstallationConflictError,
  installationDraftKey,
  installationKey,
  installationStorageKey,
  installationUndoKey,
  readInstallationDraft,
  readInstallations,
  saveInstallation,
} from "../lib/installations";

export function initialiseInstallationLedger(root: HTMLElement): void {
  const find = <T extends HTMLElement>(selector: string) => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing ledger control: ${selector}`);
    return element;
  };
  const form = find<HTMLFormElement>("[data-ledger-form]");
  const collection = find<HTMLSelectElement>('[name="collection"]');
  const skill = find<HTMLSelectElement>('[name="skill"]');
  const assistant = find<HTMLInputElement>('[name="assistant"]');
  const scope = find<HTMLSelectElement>('[name="scope"]');
  const project = find<HTMLInputElement>('[name="project"]');
  const status = find("[data-ledger-status]");
  const fields = find<HTMLFieldSetElement>("[data-ledger-fields]");
  const list = find("[data-ledger-records]");
  const template = find<HTMLTemplateElement>("[data-ledger-row]");
  const cancel = find<HTMLButtonElement>("[data-cancel-edit]");
  const reset = find<HTMLButtonElement>("[data-reset-ledger]");
  const saveButton = find<HTMLButtonElement>("[data-save-record]");
  const conflict = find("[data-ledger-conflict]");
  const undo = find<HTMLButtonElement>("[data-undo-removal]");
  const draftStatus = find("[data-draft-status]");
  const groups = Array.from(skill.querySelectorAll("optgroup"));
  let editingKey: string | undefined;
  let records: Installation[] = [];
  let baseline: Installation;
  let conflicted = false;
  let draftPersisted = true;
  let lastRemoved: Installation | undefined;

  const readForm = (): Installation => ({
    collection: collection.value,
    skill: skill.value,
    assistant: assistant.value.trim(),
    scope: scope.value === "global" ? "global" : "project",
    project: scope.value === "global" ? "" : project.value.trim(),
  });
  const isDirty = () =>
    installationKey(readForm()) !== installationKey(baseline);
  const hasDraft = () => isDirty() || conflicted;
  const updateEditMode = () => {
    cancel.hidden = !editingKey && !hasDraft();
    cancel.textContent = editingKey ? "Cancel edit" : "Discard draft";
    saveButton.textContent = editingKey
      ? "Save changes"
      : "Record installation";
    find("[data-ledger-legend]").textContent = editingKey
      ? "Edit this installation record"
      : "Record an installation";
  };
  const rememberDraft = () => {
    updateEditMode();
    try {
      if (hasDraft())
        sessionStorage.setItem(
          installationDraftKey,
          JSON.stringify({
            version: 1,
            value: readForm(),
            baseline,
            editingKey,
          }),
        );
      else sessionStorage.removeItem(installationDraftKey);
      draftPersisted = true;
      draftStatus.hidden = true;
    } catch {
      draftPersisted = !hasDraft();
      draftStatus.hidden = !hasDraft();
      draftStatus.textContent =
        "Draft recovery is unavailable in this browser. Save your changes before leaving this page.";
    }
  };
  const checkConflict = () => {
    conflicted =
      !fields.disabled &&
      editingKey !== undefined &&
      !records.some((record) => installationKey(record) === editingKey);
    conflict.hidden = !conflicted;
    saveButton.disabled = conflicted;
  };
  const rememberUndo = () => {
    undo.hidden = !lastRemoved;
    try {
      if (lastRemoved)
        sessionStorage.setItem(
          installationUndoKey,
          encodeInstallations([lastRemoved]),
        );
      else sessionStorage.removeItem(installationUndoKey);
    } catch {
      status.textContent =
        "Undo is available on this page, but this browser could not retain it across pages.";
    }
  };

  const updatePackages = (selected = "") => {
    // Remove other groups: hidden options are inconsistently supported by native selects.
    for (const group of groups) group.remove();
    const group = groups.find(
      (item) => item.dataset.collection === collection.value,
    );
    if (group) skill.append(group);
    skill.value = selected;
    if (skill.selectedIndex < 0) skill.value = "";
  };
  const updateScope = () => {
    const global = scope.value === "global";
    find("[data-project-field]").hidden = global;
    project.disabled = global;
  };
  const fillForm = (record: Installation) => {
    const knownCollection = Array.from(collection.options).some(
      (option) => option.value === record.collection,
    );
    const knownSkill =
      !record.skill ||
      groups.some(
        (group) =>
          group.dataset.collection === record.collection &&
          Array.from(group.querySelectorAll("option")).some(
            (option) => option.value === record.skill,
          ),
      );
    if (!knownCollection || !knownSkill) return false;
    collection.value = record.collection;
    updatePackages(record.skill);
    assistant.value = record.assistant;
    assistant.setCustomValidity("");
    scope.value = record.scope;
    project.value = record.project;
    updateScope();
    return true;
  };
  const endEdit = () => {
    editingKey = undefined;
    conflicted = false;
    conflict.hidden = true;
    saveButton.disabled = false;
    updateEditMode();
  };
  const discardDraft = () => {
    form.reset();
    assistant.setCustomValidity("");
    updatePackages(skill.dataset.defaultSkill);
    updateScope();
    baseline = readForm();
    endEdit();
    rememberDraft();
  };
  const render = () => {
    list.replaceChildren();
    find("[data-ledger-empty]").hidden = records.length > 0;
    find("[data-ledger-count]").textContent = records.length
      ? `(${records.length})`
      : "";
    for (const record of records) {
      const row = template.content.cloneNode(true) as DocumentFragment;
      const title = row.querySelector<HTMLElement>("[data-record-title]");
      const detail = row.querySelector<HTMLElement>("[data-record-detail]");
      const edit = row.querySelector<HTMLButtonElement>("[data-edit-record]");
      const remove = row.querySelector<HTMLButtonElement>(
        "[data-remove-record]",
      );
      if (!title || !detail || !edit || !remove) continue;
      const name =
        Array.from(collection.options).find(
          (option) => option.value === record.collection,
        )?.text ?? record.collection;
      const packageName = record.skill
        ? `${name} / ${record.skill}`
        : `${name} / whole collection`;
      title.textContent = packageName;
      detail.textContent = `${record.assistant} · ${record.scope === "global" ? "Global" : `Project (local)${record.project ? `: ${record.project}` : ""}`}`;
      edit.setAttribute(
        "aria-label",
        `Edit record for ${packageName}, ${detail.textContent}`,
      );
      remove.setAttribute(
        "aria-label",
        `Remove record for ${packageName}, ${detail.textContent}`,
      );
      edit.addEventListener("click", () => {
        if (
          hasDraft() &&
          !window.confirm(
            "Discard your unsaved ledger changes and edit this record?",
          )
        )
          return;
        if (!fillForm(record)) {
          status.textContent =
            "This package is no longer in the catalogue. Your form has been kept. Remove the old record to start again.";
          return;
        }
        editingKey = installationKey(record);
        baseline = readForm();
        checkConflict();
        rememberDraft();
        status.textContent =
          "Editing the saved record. This does not change the installation on your computer.";
        assistant.focus();
      });
      remove.addEventListener("click", () => {
        let removed: Installation | undefined;
        if (
          persist((current) => {
            removed = current.find(
              (item) => installationKey(item) === installationKey(record),
            );
            return current.filter(
              (item) => installationKey(item) !== installationKey(record),
            );
          })
        ) {
          status.textContent = removed
            ? "Record removed. You can undo this removal. The package on your computer is unchanged."
            : "This record was already removed in another tab.";
          if (removed) lastRemoved = removed;
          rememberUndo();
          checkConflict();
          rememberDraft();
          (undo.hidden ? saveButton : undo).focus();
        }
      });
      list.append(row);
    }
  };
  const load = () => {
    try {
      records = readInstallations(localStorage.getItem(installationStorageKey));
      fields.disabled = false;
      reset.hidden = true;
    } catch {
      records = [];
      fields.disabled = true;
      reset.hidden = false;
      status.textContent =
        "Saved records could not be read. Allow browser storage, or clear unreadable records to start again.";
    }
    render();
    checkConflict();
  };
  function persist(
    change: (current: Installation[]) => Installation[],
  ): boolean {
    try {
      // Read fresh storage so a change does not overwrite another tab's latest records.
      const next = change(
        readInstallations(localStorage.getItem(installationStorageKey)),
      );
      localStorage.setItem(installationStorageKey, encodeInstallations(next));
      records = next;
      render();
      return true;
    } catch (error) {
      if (error instanceof InstallationConflictError) {
        load();
        rememberDraft();
        status.textContent =
          "The record you were editing changed or was removed. Your draft has been kept; choose how to continue below.";
        return false;
      }
      status.textContent =
        "The record could not be saved. Browser storage may be blocked or full. Keep your details here and try again after allowing storage or removing an old record.";
      return false;
    }
  }
  collection.addEventListener("change", () => updatePackages());
  scope.addEventListener("change", updateScope);
  form.addEventListener("input", rememberDraft);
  form.addEventListener("change", rememberDraft);
  window.addEventListener("beforeunload", (event) => {
    if (hasDraft() && !draftPersisted) {
      event.preventDefault();
    }
  });
  cancel.addEventListener("click", () => {
    const wasEditing = editingKey !== undefined;
    discardDraft();
    status.textContent = wasEditing
      ? "Edit cancelled. The saved record is unchanged."
      : "Draft discarded. Saved records are unchanged.";
  });
  reset.addEventListener("click", () => {
    try {
      localStorage.removeItem(installationStorageKey);
      status.textContent =
        "Unreadable records cleared. You can start a new ledger.";
      load();
    } catch {
      status.textContent =
        "Browser storage is blocked. Allow storage for this site, then reload to use the ledger.";
    }
  });
  find<HTMLButtonElement>("[data-save-as-new]").addEventListener(
    "click",
    () => {
      endEdit();
      rememberDraft();
      form.requestSubmit();
    },
  );
  find<HTMLButtonElement>("[data-discard-conflict]").addEventListener(
    "click",
    () => {
      discardDraft();
      status.textContent =
        "Draft discarded. The latest saved records are shown below.";
      saveButton.focus();
    },
  );
  undo.addEventListener("click", () => {
    const removed = lastRemoved;
    if (removed && persist((current) => saveInstallation(current, removed))) {
      lastRemoved = undefined;
      rememberUndo();
      checkConflict();
      rememberDraft();
      status.textContent =
        "Removal undone. The saved record has been restored.";
      saveButton.focus();
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (conflicted) return;
    const record = readForm();
    if (!record.assistant) {
      assistant.setCustomValidity(
        "Enter the assistant used for this installation.",
      );
      assistant.reportValidity();
      return;
    }
    if (persist((current) => saveInstallation(current, record, editingKey))) {
      baseline = readForm();
      endEdit();
      rememberDraft();
      status.textContent = "Installation record saved in this browser.";
    }
  });
  assistant.addEventListener("input", () => assistant.setCustomValidity(""));
  window.addEventListener("storage", (event) => {
    if (event.key === installationStorageKey || event.key === null) {
      load();
      rememberDraft();
      if (!fields.disabled)
        status.textContent = conflicted
          ? "The record you were editing changed or was removed. Your draft has been kept; choose how to continue below."
          : "The ledger changed in another tab. The latest records are shown below; your form has been kept.";
    }
  });
  updatePackages(skill.dataset.defaultSkill);
  updateScope();
  baseline = readForm();
  load();
  try {
    const draft = readInstallationDraft(
      sessionStorage.getItem(installationDraftKey),
    );
    if (draft) {
      if (!fillForm(draft.value))
        throw new Error("Draft package is no longer available.");
      baseline = draft.baseline;
      editingKey = draft.editingKey;
      checkConflict();
      updateEditMode();
      root.setAttribute("open", "");
      if (!fields.disabled)
        status.textContent = conflicted
          ? "Your draft was recovered, but its saved record changed or was removed. Choose how to continue below."
          : "Your unsaved draft has been recovered in this tab.";
    }
  } catch {
    draftStatus.hidden = false;
    draftStatus.textContent =
      "A draft could not be recovered. Browser storage may be blocked, or the saved draft may be unreadable. Saved installation records are unchanged.";
  }
  try {
    lastRemoved = readInstallations(
      sessionStorage.getItem(installationUndoKey),
    )[0];
    undo.hidden = !lastRemoved;
  } catch {
    /* The saved ledger remains usable without an Undo history. */
  }
  find("[data-ledger-controls]").hidden = false;
}
