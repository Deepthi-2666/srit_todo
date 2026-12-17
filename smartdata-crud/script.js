"use strict";

const STORAGE_KEY = "smartdata.crud.v1";
const UNDO_WINDOW_MS = 8000;
const DEPARTMENTS = ["Engineering", "Finance", "Human Resources", "Marketing", "Operations", "Sales", "Other"];
const $ = (selector) => document.querySelector(selector);

const elements = {
  form: $("#record-form"),
  name: $("#record-name"),
  email: $("#record-email"),
  phone: $("#record-phone"),
  department: $("#record-department"),
  recordId: $("#record-id"),
  formError: $("#form-error"),
  body: $("#records-body"),
  emptyState: $("#empty-state"),
  emptyTitle: $("#empty-title"),
  emptyDescription: $("#empty-description"),
  search: $("#search-input"),
  departmentFilter: $("#department-filter"),
  sort: $("#sort-select"),
  pageSize: $("#page-size"),
  pageInfo: $("#page-info"),
  previousPage: $("#prev-page"),
  nextPage: $("#next-page"),
  editDialog: $("#edit-dialog"),
  editForm: $("#edit-form"),
  editId: $("#edit-id"),
  editName: $("#edit-name"),
  editEmail: $("#edit-email"),
  editPhone: $("#edit-phone"),
  editDepartment: $("#edit-department"),
  editError: $("#edit-error"),
  deleteDialog: $("#delete-dialog"),
  deleteMessage: $("#delete-message"),
  toastRegion: $("#toast-region"),
  importInput: $("#import-json-input"),
};

const state = {
  records: [],
  stats: { updated: 0, deleted: 0 },
  page: 1,
  search: "",
  department: "",
  sort: "newest",
  pageSize: 10,
  editingId: null,
  deletingId: null,
  undoDelete: null,
  theme: "light",
};

let searchTimer = 0;
let undoTimer = 0;

function loadState() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return;
    const parsed = JSON.parse(stored);
    if (!parsed || !Array.isArray(parsed.records)) {
      throw new Error("Saved data has an unexpected format.");
    }

    state.records = parsed.records.filter((record) =>
      record && typeof record.id === "string" && typeof record.name === "string"
      && typeof record.email === "string" && typeof record.phone === "string"
      && typeof record.department === "string"
    );
    state.stats = {
      updated: Number.isSafeInteger(parsed.stats && parsed.stats.updated) ? parsed.stats.updated : 0,
      deleted: Number.isSafeInteger(parsed.stats && parsed.stats.deleted) ? parsed.stats.deleted : 0,
    };
    state.theme = parsed.theme === "dark" ? "dark" : "light";

    if (parsed.undoDelete && parsed.undoDelete.record && parsed.undoDelete.expiresAt > Date.now()) {
      state.undoDelete = parsed.undoDelete;
    }
  } catch (error) {
    console.error("Could not load SmartData from localStorage:", error);
    showToast("Saved data could not be read. New changes may not be saved.");
  }
}

function persistState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      records: state.records,
      stats: state.stats,
      theme: state.theme,
      undoDelete: state.undoDelete,
    }));
    return true;
  } catch (error) {
    console.error("Could not save SmartData to localStorage:", error);
    showToast("Could not save to this browser. Check available storage and privacy settings.");
    return false;
  }
}

function makeId() {
  const suffix = window.crypto && typeof window.crypto.randomUUID === "function"
    ? window.crypto.randomUUID().slice(0, 8).toUpperCase()
    : Math.random().toString(36).slice(2, 10).toUpperCase();
  return `SD-${Date.now().toString(36).toUpperCase()}-${suffix}`;
}

function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

function emailAlreadyExists(email, exceptId = null) {
  const normalized = normalizeEmail(email);
  return state.records.some((record) => record.id !== exceptId && normalizeEmail(record.email) === normalized);
}

function getFormValues(prefix = "") {
  const field = (name) => $(`#${prefix}${name}`);
  return {
    name: field("name").value.trim(),
    email: field("email").value.trim(),
    phone: field("phone").value.trim(),
    department: field("department").value.trim(),
  };
}

function showFormError(target, message) {
  target.textContent = message;
  target.hidden = !message;
}

function showToast(message, actionLabel = "", action = null, duration = 4200) {
  const toast = document.createElement("div");
  toast.className = "toast";

  const text = document.createElement("span");
  text.className = "toast-message";
  text.textContent = message;
  toast.append(text);

  if (actionLabel && typeof action === "function") {
    const actionButton = document.createElement("button");
    actionButton.type = "button";
    actionButton.className = "toast-action";
    actionButton.textContent = actionLabel;
    actionButton.addEventListener("click", () => {
      action();
      removeToast(toast);
    });
    toast.append(actionButton);
  }

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "toast-close";
  closeButton.setAttribute("aria-label", "Dismiss notification");
  closeButton.textContent = "×";
  closeButton.addEventListener("click", () => removeToast(toast));
  toast.append(closeButton);

  elements.toastRegion.append(toast);
  window.setTimeout(() => removeToast(toast), duration);
}

function removeToast(toast) {
  if (!toast.isConnected) return;
  toast.classList.add("leaving");
  window.setTimeout(() => toast.remove(), 190);
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function renderStats() {
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recent = state.records.filter((record) => new Date(record.createdAt).getTime() >= sevenDaysAgo).length;
  $("#stat-total").textContent = String(state.records.length);
  $("#stat-recent").textContent = String(recent);
  $("#stat-updated").textContent = String(state.stats.updated);
  $("#stat-deleted").textContent = String(state.stats.deleted);
  $("#record-count").textContent = String(getFilteredRecords().length);
}

function getFilteredRecords() {
  const query = state.search.toLowerCase();
  const filtered = state.records.filter((record) => {
    const matchesSearch = !query
      || record.id.toLowerCase().includes(query)
      || record.name.toLowerCase().includes(query)
      || record.email.toLowerCase().includes(query);
    const matchesDepartment = !state.department || record.department === state.department;
    return matchesSearch && matchesDepartment;
  });

  const sorters = {
    newest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    oldest: (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
    "name-asc": (a, b) => a.name.localeCompare(b.name),
    "name-desc": (a, b) => b.name.localeCompare(a.name),
    id: (a, b) => a.id.localeCompare(b.id),
  };
  filtered.sort(sorters[state.sort] || sorters.newest);
  return filtered;
}

function addCell(row, value, className = "") {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  cell.textContent = value;
  row.append(cell);
  return cell;
}

function createActionButton(label, symbol, className, id) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `row-action ${className}`;
  button.dataset.action = className;
  button.dataset.id = id;
  button.setAttribute("aria-label", `${label} ${id}`);
  button.title = label;
  button.textContent = symbol;
  return button;
}

function renderTable() {
  const records = getFilteredRecords();
  const maxPage = Math.max(1, Math.ceil(records.length / state.pageSize));
  state.page = Math.min(state.page, maxPage);
  const start = (state.page - 1) * state.pageSize;
  const visible = records.slice(start, start + state.pageSize);
  elements.body.replaceChildren();

  for (const record of visible) {
    const row = document.createElement("tr");
    row.dataset.id = record.id;
    addCell(row, record.id, "id-cell");

    const personCell = document.createElement("td");
    const person = document.createElement("div");
    person.className = "person-cell";
    const avatar = document.createElement("span");
    avatar.className = "person-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = record.name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join("");
    const details = document.createElement("span");
    details.className = "person-details";
    const name = document.createElement("strong");
    name.textContent = record.name;
    const email = document.createElement("span");
    email.textContent = record.email;
    details.append(name, email);
    person.append(avatar, details);
    personCell.append(person);
    row.append(personCell);

    addCell(row, record.phone);
    const departmentCell = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = "department-badge";
    badge.textContent = record.department;
    departmentCell.append(badge);
    row.append(departmentCell);
    addCell(row, formatDate(record.createdAt));

    const actions = document.createElement("td");
    const actionGroup = document.createElement("div");
    actionGroup.className = "action-buttons";
    actionGroup.append(
      createActionButton("Edit", "✎", "edit", record.id),
      createActionButton("Delete", "⌫", "delete", record.id)
    );
    actions.append(actionGroup);
    row.append(actions);
    elements.body.append(row);
  }

  const hasResults = records.length > 0;
  elements.emptyState.hidden = hasResults;
  if (!hasResults) {
    const hasFilters = Boolean(state.search || state.department);
    elements.emptyTitle.textContent = hasFilters ? "No matching records" : "No records yet";
    elements.emptyDescription.textContent = hasFilters
      ? "Try changing the search or department filter."
      : "Add your first person with the form to get started.";
  }

  const first = records.length ? start + 1 : 0;
  const last = Math.min(start + state.pageSize, records.length);
  elements.pageInfo.textContent = `Showing ${first}–${last} of ${records.length}`;
  elements.previousPage.disabled = state.page <= 1;
  elements.nextPage.disabled = state.page >= maxPage;
  renderStats();
}

function updateDepartmentFilter() {
  const current = elements.departmentFilter.value;
  const departments = [...new Set([...DEPARTMENTS, ...state.records.map((record) => record.department)])].sort((a, b) => a.localeCompare(b));
  elements.departmentFilter.replaceChildren(new Option("All departments", ""));
  for (const department of departments) {
    elements.departmentFilter.add(new Option(department, department));
  }
  elements.departmentFilter.value = departments.includes(current) ? current : "";
  state.department = elements.departmentFilter.value;
}

function renderAll() {
  updateDepartmentFilter();
  renderTable();
  applyTheme();
}

function applyTheme() {
  document.body.dataset.theme = state.theme;
  const button = $("#theme-toggle");
  const isDark = state.theme === "dark";
  button.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
  button.title = `Switch to ${isDark ? "light" : "dark"} mode`;
  button.firstElementChild.textContent = isDark ? "☀" : "☾";
}

function addRecord(event) {
  event.preventDefault();
  showFormError(elements.formError, "");
  if (!elements.form.reportValidity()) return;

  const values = getFormValues("record-");
  if (emailAlreadyExists(values.email)) {
    showFormError(elements.formError, "A record with this email address already exists.");
    elements.email.focus();
    return;
  }

  const record = { id: makeId(), ...values, createdAt: new Date().toISOString(), updatedAt: null };
  state.records.unshift(record);
  if (!persistState()) {
    state.records.shift();
    return;
  }

  state.search = "";
  elements.search.value = "";
  elements.departmentFilter.value = "";
  state.department = "";
  state.sort = "newest";
  elements.sort.value = "newest";
  state.page = 1;
  elements.form.reset();
  elements.recordId.value = "Assigned automatically";
  renderAll();
  showToast(`Record added. ID: ${record.id}`);
  elements.name.focus();
}

function openEditDialog(id) {
  const record = state.records.find((item) => item.id === id);
  if (!record) {
    showToast("That record is no longer available.");
    return;
  }
  state.editingId = id;
  elements.editId.value = record.id;
  elements.editName.value = record.name;
  elements.editEmail.value = record.email;
  elements.editPhone.value = record.phone;
  elements.editDepartment.replaceChildren(new Option("Select a department", ""));
  const departments = [...new Set([...DEPARTMENTS, record.department])].sort((a, b) => a.localeCompare(b));
  for (const department of departments) elements.editDepartment.add(new Option(department, department));
  elements.editDepartment.value = record.department;
  showFormError(elements.editError, "");
  elements.editDialog.showModal();
  elements.editName.focus();
}

function updateRecord(event) {
  event.preventDefault();
  showFormError(elements.editError, "");
  if (!elements.editForm.reportValidity()) return;
  const record = state.records.find((item) => item.id === state.editingId);
  if (!record) {
    elements.editDialog.close();
    showToast("That record is no longer available.");
    return;
  }

  const values = getFormValues("edit-");
  if (emailAlreadyExists(values.email, record.id)) {
    showFormError(elements.editError, "Another record already uses this email address.");
    elements.editEmail.focus();
    return;
  }

  const previous = { ...record };
  Object.assign(record, values, { updatedAt: new Date().toISOString() });
  state.stats.updated += 1;
  if (!persistState()) {
    Object.assign(record, previous);
    state.stats.updated -= 1;
    return;
  }

  elements.editDialog.close();
  state.editingId = null;
  renderAll();
  showToast("Record updated successfully.");
}

function askToDelete(id) {
  const record = state.records.find((item) => item.id === id);
  if (!record) {
    showToast("That record is no longer available.");
    return;
  }
  state.deletingId = id;
  elements.deleteMessage.textContent = `${record.name} will be removed from your directory. You can undo this for a few seconds.`;
  elements.deleteDialog.showModal();
}

function deleteRecord() {
  const row = [...elements.body.rows].find((item) => item.dataset.id === state.deletingId);
  if (row) row.classList.add("is-removing");
  elements.deleteDialog.close();
  const id = state.deletingId;
  state.deletingId = null;
  window.setTimeout(() => {
    const index = state.records.findIndex((record) => record.id === id);
    if (index < 0) return;
    const [record] = state.records.splice(index, 1);
    const previousStats = state.stats.deleted;
    state.stats.deleted += 1;
    state.undoDelete = { record, index, expiresAt: Date.now() + UNDO_WINDOW_MS };
    if (!persistState()) {
      state.records.splice(index, 0, record);
      state.stats.deleted = previousStats;
      state.undoDelete = null;
      renderAll();
      return;
    }

    clearTimeout(undoTimer);
    undoTimer = window.setTimeout(expireUndo, UNDO_WINDOW_MS);
    renderAll();
    showToast(`${record.name} was deleted.`, "Undo", undoDelete, UNDO_WINDOW_MS);
  }, 210);
}

function undoDelete() {
  const deleted = state.undoDelete;
  if (!deleted || deleted.expiresAt <= Date.now()) {
    showToast("The undo period has expired.");
    expireUndo();
    return;
  }
  if (emailAlreadyExists(deleted.record.email)) {
    showToast("Undo unavailable: that email address is now used by another record.");
    expireUndo();
    return;
  }

  state.records.splice(Math.min(deleted.index, state.records.length), 0, deleted.record);
  state.undoDelete = null;
  clearTimeout(undoTimer);
  if (!persistState()) {
    state.records = state.records.filter((record) => record.id !== deleted.record.id);
    state.undoDelete = deleted;
    return;
  }
  renderAll();
  showToast("Record restored.");
}

function expireUndo() {
  clearTimeout(undoTimer);
  state.undoDelete = null;
  persistState();
}

function csvEscape(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function exportCsv() {
  if (!state.records.length) {
    showToast("There are no records to export yet.");
    return;
  }
  const columns = ["id", "name", "email", "phone", "department", "createdAt", "updatedAt"];
  const rows = [columns.map(csvEscape).join(",")];
  for (const record of state.records) rows.push(columns.map((key) => csvEscape(record[key])).join(","));
  const blob = new Blob(["\uFEFF", rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  downloadBlob(blob, `smartdata-records-${new Date().toISOString().slice(0, 10)}.csv`);
  showToast("CSV export is ready.");
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function normalizeImportedRecord(value) {
  if (!value || typeof value !== "object") return null;
  const name = typeof value.name === "string" ? value.name.trim() : "";
  const email = typeof value.email === "string" ? value.email.trim() : "";
  const phone = typeof value.phone === "string" ? value.phone.trim() : "";
  const department = typeof value.department === "string" ? value.department.trim() : "";
  if (!name || name.length > 80 || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (!phone || !/^[0-9+() .-]{7,24}$/.test(phone) || !department || department.length > 60) return null;
  return { name, email, phone, department };
}

async function importJson(file) {
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch (error) {
    console.error("Could not parse imported JSON:", error);
    showToast("That file is not valid JSON.");
    return;
  }

  const candidates = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.records) ? parsed.records : null;
  if (!candidates) {
    showToast("JSON must contain an array of records or a records array.");
    return;
  }

  const seenEmails = new Set(state.records.map((record) => normalizeEmail(record.email)));
  const imported = [];
  let skipped = 0;
  for (const candidate of candidates) {
    const values = normalizeImportedRecord(candidate);
    if (!values || seenEmails.has(normalizeEmail(values.email))) {
      skipped += 1;
      continue;
    }
    seenEmails.add(normalizeEmail(values.email));
    imported.push({ id: makeId(), ...values, createdAt: new Date().toISOString(), updatedAt: null });
  }

  if (!imported.length) {
    showToast(skipped ? "No records imported. Check fields and duplicate emails." : "The JSON file contains no records.");
    return;
  }

  const original = state.records;
  state.records = [...imported, ...original];
  if (!persistState()) {
    state.records = original;
    return;
  }
  state.page = 1;
  renderAll();
  showToast(`${imported.length} record${imported.length === 1 ? "" : "s"} imported${skipped ? `; ${skipped} skipped` : ""}.`);
}

function setTheme() {
  state.theme = state.theme === "dark" ? "light" : "dark";
  if (persistState()) applyTheme();
  else state.theme = state.theme === "dark" ? "light" : "dark";
}

function setTodayDate() {
  $("#today-date").textContent = new Intl.DateTimeFormat(undefined, {
    weekday: "short", month: "long", day: "numeric", year: "numeric",
  }).format(new Date());
}

function bindEvents() {
  elements.form.addEventListener("submit", addRecord);
  elements.form.addEventListener("reset", () => {
    window.setTimeout(() => {
      elements.recordId.value = "Assigned automatically";
      showFormError(elements.formError, "");
    }, 0);
  });
  elements.editForm.addEventListener("submit", updateRecord);

  elements.body.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    if (button.dataset.action === "edit") openEditDialog(button.dataset.id);
    if (button.dataset.action === "delete") askToDelete(button.dataset.id);
  });

  $("#confirm-delete").addEventListener("click", deleteRecord);
  document.querySelectorAll("[data-close-dialog]").forEach((button) => {
    button.addEventListener("click", () => {
      const dialog = document.getElementById(button.dataset.closeDialog);
      if (dialog && dialog.open) dialog.close();
    });
  });

  elements.search.addEventListener("input", () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      state.search = elements.search.value.trim();
      state.page = 1;
      renderTable();
    }, 180);
  });
  elements.departmentFilter.addEventListener("change", () => {
    state.department = elements.departmentFilter.value;
    state.page = 1;
    renderTable();
  });
  elements.sort.addEventListener("change", () => {
    state.sort = elements.sort.value;
    renderTable();
  });
  elements.pageSize.addEventListener("change", () => {
    state.pageSize = Number(elements.pageSize.value);
    state.page = 1;
    renderTable();
  });
  elements.previousPage.addEventListener("click", () => {
    if (state.page > 1) {
      state.page -= 1;
      renderTable();
    }
  });
  elements.nextPage.addEventListener("click", () => {
    const pages = Math.ceil(getFilteredRecords().length / state.pageSize);
    if (state.page < pages) {
      state.page += 1;
      renderTable();
    }
  });

  $("#export-csv").addEventListener("click", exportCsv);
  $("#import-json-btn").addEventListener("click", () => elements.importInput.click());
  elements.importInput.addEventListener("change", async () => {
    const [file] = elements.importInput.files || [];
    if (file) await importJson(file);
    elements.importInput.value = "";
  });
  $("#theme-toggle").addEventListener("click", setTheme);

  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey
        && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
      event.preventDefault();
      elements.search.focus();
    }
    if (event.key === "Escape") {
      state.editingId = null;
      state.deletingId = null;
    }
  });
}

function restoreUndoToast() {
  if (!state.undoDelete) return;
  const remaining = state.undoDelete.expiresAt - Date.now();
  if (remaining <= 0) {
    expireUndo();
    return;
  }
  undoTimer = window.setTimeout(expireUndo, remaining);
  showToast(`${state.undoDelete.record.name} was deleted.`, "Undo", undoDelete, remaining);
}

function initialize() {
  loadState();
  state.pageSize = Number(elements.pageSize.value);
  elements.sort.value = state.sort;
  setTodayDate();
  bindEvents();
  renderAll();
  restoreUndoToast();
}

initialize();
