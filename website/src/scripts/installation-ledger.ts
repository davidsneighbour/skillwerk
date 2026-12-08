import {
  encodeInstallations,
  type Installation,
  installationKey,
  installationStorageKey,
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
  const groups = Array.from(skill.querySelectorAll("optgroup"));
  const defaultCollection = collection.value;
  let editingKey: string | undefined;
  let records: Installation[] = [];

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
  const endEdit = () => {
    editingKey = undefined;
    cancel.hidden = true;
    find("[data-save-record]").textContent = "Record installation";
    find("[data-ledger-legend]").textContent = "Record an installation";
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
        collection.value = record.collection;
        if (collection.selectedIndex < 0) {
          status.textContent =
            "This collection is no longer in the catalogue. Remove its record to start again.";
          collection.value = defaultCollection;
          return;
        }
        updatePackages(record.skill);
        if (skill.value !== record.skill) {
          status.textContent =
            "This skill is no longer in the catalogue. Remove its record to start again.";
          return;
        }
        assistant.value = record.assistant;
        scope.value = record.scope;
        project.value = record.project;
        updateScope();
        editingKey = installationKey(record);
        cancel.hidden = false;
        find("[data-save-record]").textContent = "Save changes";
        find("[data-ledger-legend]").textContent =
          "Edit this installation record";
        status.textContent =
          "Editing the saved record. This does not change the installation on your computer.";
        assistant.focus();
      });
      remove.addEventListener("click", () => {
        if (
          persist((current) =>
            current.filter(
              (item) => installationKey(item) !== installationKey(record),
            ),
          )
        ) {
          if (editingKey === installationKey(record)) endEdit();
          status.textContent =
            "Record removed. The package on your computer is unchanged.";
          find<HTMLButtonElement>("[data-save-record]").focus();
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
    } catch {
      status.textContent =
        "The record could not be saved. Browser storage may be blocked or full. Keep your details here and try again after allowing storage or removing an old record.";
      return false;
    }
  }
  collection.addEventListener("change", () => updatePackages());
  scope.addEventListener("change", updateScope);
  cancel.addEventListener("click", () => {
    endEdit();
    form.reset();
    updatePackages(skill.dataset.defaultSkill);
    updateScope();
    status.textContent = "Edit cancelled. The saved record is unchanged.";
  });
  reset.addEventListener("click", () => {
    try {
      localStorage.removeItem(installationStorageKey);
      status.textContent =
        "Unreadable records cleared. You can start a new ledger.";
      endEdit();
      load();
    } catch {
      status.textContent =
        "Browser storage is blocked. Allow storage for this site, then reload to use the ledger.";
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const record: Installation = {
      collection: collection.value,
      skill: skill.value,
      assistant: assistant.value.trim(),
      scope: scope.value === "global" ? "global" : "project",
      project: scope.value === "global" ? "" : project.value.trim(),
    };
    if (!record.assistant) {
      assistant.setCustomValidity(
        "Enter the assistant used for this installation.",
      );
      assistant.reportValidity();
      return;
    }
    if (persist((current) => saveInstallation(current, record, editingKey))) {
      endEdit();
      status.textContent = "Installation record saved in this browser.";
    }
  });
  assistant.addEventListener("input", () => assistant.setCustomValidity(""));
  window.addEventListener("storage", (event) => {
    if (event.key === installationStorageKey || event.key === null) {
      endEdit();
      status.textContent =
        "The ledger changed in another tab. The latest records are shown below.";
      load();
    }
  });
  updatePackages(skill.dataset.defaultSkill);
  updateScope();
  load();
  find("[data-ledger-controls]").hidden = false;
}
