"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const csrfToken = () => $('meta[name="csrf-token"]')?.content || "";

const INSPIRATION = [
  ["Almost everything will work again if you unplug it for a few minutes, including you.", "Anne Lamott"],
  ["The secret of getting ahead is getting started.", "Mark Twain"],
  ["In the middle of difficulty lies opportunity.", "Albert Einstein"],
  ["Be where you are; otherwise you will miss your life.", "Buddha"],
  ["There is no greater agony than bearing an untold story inside you.", "Maya Angelou"],
];

function showToast(message, type = "success") {
  const region = $("[data-toast-region]");
  if (!region) return;
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  region.append(toast);
  window.setTimeout(() => {
    toast.classList.add("leaving");
    window.setTimeout(() => toast.remove(), 220);
  }, 3600);
}

function initializeMessages() {
  $$(".message-close").forEach((button) => {
    button.addEventListener("click", () => button.closest(".message")?.remove());
  });
  if ($$(".message").length) {
    window.setTimeout(() => $$(".message").forEach((message) => message.remove()), 6000);
  }
}

function initializeTheme() {
  const button = $("[data-theme-toggle]");
  if (!button) return;
  button.addEventListener("click", async () => {
    const body = document.body;
    const oldTheme = body.dataset.theme === "dark" ? "dark" : "light";
    const nextTheme = oldTheme === "dark" ? "light" : "dark";
    body.dataset.theme = nextTheme;
    button.textContent = nextTheme === "dark" ? "☼" : "☾";
    button.setAttribute("aria-label", `Switch to ${nextTheme === "dark" ? "light" : "dark"} theme`);
    const payload = new URLSearchParams({ theme: nextTheme });
    try {
      const response = await fetch(button.dataset.themeUrl, {
        method: "POST",
        headers: { "X-CSRFToken": csrfToken(), "Content-Type": "application/x-www-form-urlencoded" },
        body: payload.toString(),
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("Theme preference could not be saved.");
    } catch (error) {
      body.dataset.theme = oldTheme;
      button.textContent = oldTheme === "dark" ? "☼" : "☾";
      button.setAttribute("aria-label", `Switch to ${oldTheme === "dark" ? "light" : "dark"} theme`);
      console.error("Could not save theme setting:", error);
      showToast("Theme changed for this page, but the preference could not be saved.", "error");
    }
  });
}

function initializeSidebar() {
  const sidebar = $("#app-sidebar");
  const button = $("[data-sidebar-toggle]");
  if (!sidebar || !button) return;
  button.addEventListener("click", () => {
    sidebar.classList.toggle("open");
    button.setAttribute("aria-expanded", String(sidebar.classList.contains("open")));
  });
  document.addEventListener("click", (event) => {
    if (window.innerWidth <= 1000 && sidebar.classList.contains("open")
        && !sidebar.contains(event.target) && !button.contains(event.target)) {
      sidebar.classList.remove("open");
      button.setAttribute("aria-expanded", "false");
    }
  });
}

function initializeClockAndGreeting() {
  const greeting = $("[data-greeting]");
  const clock = $("[data-live-clock]");
  if (!greeting && !clock) return;
  const update = () => {
    const hour = new Date().getHours();
    if (greeting) {
      greeting.textContent = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    }
    if (clock) {
      clock.textContent = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date());
    }
  };
  update();
  window.setInterval(update, 30_000);
}

function initializeQuote() {
  const quote = $("[data-rotating-quote]");
  const button = $("[data-new-quote]");
  if (!quote || !button) return;
  let index = 0;
  const author = $(".quote-author");
  button.addEventListener("click", () => {
    index = (index + 1 + Math.floor(Math.random() * (INSPIRATION.length - 1))) % INSPIRATION.length;
    quote.textContent = `“${INSPIRATION[index][0]}”`;
    if (author) author.textContent = `— ${INSPIRATION[index][1]}`;
  });
}

function initializeActivityChart() {
  const chart = $("[data-activity-chart]");
  const source = $("#activity-data");
  if (!chart || !source) return;
  let activity = [];
  try {
    activity = JSON.parse(source.textContent || "[]");
  } catch (error) {
    console.error("Could not read writing activity:", error);
    return;
  }
  const counts = new Map(activity.map((item) => [item.entry_date, item.total]));
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const days = new Date(year, month + 1, 0).getDate();
  const maximum = Math.max(1, ...counts.values());
  for (let day = 1; day <= days; day += 1) {
    const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const count = counts.get(dateKey) || 0;
    const bar = document.createElement("span");
    bar.className = "activity-bar";
    bar.dataset.count = String(count);
    bar.style.height = `${Math.max(7, Math.round((count / maximum) * 70))}px`;
    bar.title = `${day}: ${count} entr${count === 1 ? "y" : "ies"}`;
    if (day === 1 || day % 5 === 0 || day === days) {
      const label = document.createElement("span");
      label.className = "activity-bar-label";
      label.textContent = String(day);
      bar.append(label);
    }
    chart.append(bar);
  }
}

function initializeEditor() {
  const wrapper = $("[data-entry-editor]");
  const form = $("#entry-editor-form");
  const editor = $("[data-editor-content]");
  const contentField = $("#id_content");
  if (!wrapper || !form || !editor || !contentField) return;

  const status = $("[data-autosave-status]", wrapper);
  const wordCount = $("[data-word-count]", wrapper);
  const charCount = $("[data-char-count]", wrapper);
  const readingTime = $("[data-reading-time]", wrapper);
  const updateCounts = () => {
    const text = editor.innerText.replace(/\s+/g, " ").trim();
    const words = text ? text.split(" ").length : 0;
    if (wordCount) wordCount.textContent = String(words);
    if (charCount) charCount.textContent = String(text.length);
    if (readingTime) readingTime.textContent = String(Math.max(1, Math.ceil(words / 220)));
    contentField.value = editor.innerHTML;
  };

  editor.addEventListener("input", () => {
    updateCounts();
    scheduleDraftSave();
  });
  $("#id_title")?.addEventListener("input", scheduleDraftSave);
  editor.addEventListener("blur", updateCounts);
  updateCounts();

  $$(".editor-toolbar [data-command]", wrapper).forEach((button) => {
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => {
      editor.focus();
      const command = button.dataset.command;
      const value = button.dataset.value || null;
      document.execCommand(command, false, value);
      updateCounts();
      scheduleDraftSave();
    });
  });

  $("[data-font-family]", wrapper)?.addEventListener("change", (event) => {
    editor.focus();
    document.execCommand("fontName", false, event.currentTarget.value);
    updateCounts();
    scheduleDraftSave();
  });
  $("[data-font-size]", wrapper)?.addEventListener("change", (event) => {
    editor.focus();
    document.execCommand("fontSize", false, event.currentTarget.value);
    updateCounts();
    scheduleDraftSave();
  });
  $("[data-writing-theme]", wrapper)?.addEventListener("change", (event) => {
    editor.dataset.writingTheme = event.currentTarget.value;
  });

  form.addEventListener("submit", (event) => {
    updateCounts();
    if (!$("#id_title").value.trim()) {
      event.preventDefault();
      $("#id_title").focus();
    }
  });

  let saveTimer;
  let saving = false;
  let changedWhileSaving = false;
  async function saveDraft() {
    if (wrapper.dataset.isNew !== "true") return;
    if (saving) {
      changedWhileSaving = true;
      return;
    }
    saving = true;
    if (status) status.textContent = "Saving your private draft…";
    try {
      const response = await fetch(wrapper.dataset.autosaveUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRFToken": csrfToken() },
        credentials: "same-origin",
        body: JSON.stringify({ title: $("#id_title").value, content: editor.innerHTML }),
      });
      const result = await response.json();
      if (!response.ok || !result.saved) throw new Error(result.error || "Draft could not be saved.");
      if (status) status.textContent = "Draft saved privately · " + new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(result.updated_at));
    } catch (error) {
      if (status) status.textContent = "Draft not saved · check your connection";
      console.error("Draft autosave failed:", error);
    } finally {
      saving = false;
      if (changedWhileSaving) {
        changedWhileSaving = false;
        scheduleDraftSave();
      }
    }
  }
  function scheduleDraftSave() {
    if (wrapper.dataset.isNew !== "true") return;
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(saveDraft, 900);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      window.clearTimeout(saveTimer);
      saveDraft();
    }
  });

  $("[data-fullscreen]", wrapper)?.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (wrapper.requestFullscreen) {
        await wrapper.requestFullscreen();
      } else {
        document.body.classList.toggle("editor-focus");
      }
    } catch (error) {
      console.error("Could not enter writing focus mode:", error);
      document.body.classList.toggle("editor-focus");
    }
  });
}

function initializeConfirmDialog() {
  const dialog = $("[data-confirm-dialog]");
  if (!dialog) return;
  let pendingForm = null;
  $$("form[data-confirm-form]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      if (form.dataset.confirmed === "true") {
        delete form.dataset.confirmed;
        return;
      }
      event.preventDefault();
      pendingForm = form;
      $("[data-confirm-message]", dialog).textContent = form.dataset.confirmMessage || "This action cannot be undone. Continue?";
      if (!dialog.open) dialog.showModal();
    });
  });
  $("[data-confirm-cancel]", dialog)?.addEventListener("click", () => {
    pendingForm = null;
    dialog.close();
  });
  $("[data-confirm-accept]", dialog)?.addEventListener("click", () => {
    if (!pendingForm) return;
    const form = pendingForm;
    pendingForm = null;
    dialog.close();
    form.dataset.confirmed = "true";
    form.requestSubmit();
  });
}

function initializeFetchToggles() {
  $$("form[data-fetch-toggle]").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = $("button[type='submit']", form);
      if (button) button.disabled = true;
      try {
        const response = await fetch(form.action, {
          method: "POST",
          headers: { "X-CSRFToken": csrfToken() },
          body: new FormData(form),
          credentials: "same-origin",
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "That change could not be saved.");
        if ("is_favorite" in result && button) {
          button.textContent = result.is_favorite ? "♥" : "♡";
          button.setAttribute("aria-label", result.is_favorite ? "Remove from favorites" : "Add to favorites");
        }
        if ("field" in result && button) {
          button.textContent = result.value ? "♡ Saved" : "♡ Favorite";
        }
        showToast("Your change was saved.");
      } catch (error) {
        console.error("Could not save this quick action:", error);
        showToast(error.message, "error");
      } finally {
        if (button) button.disabled = false;
      }
    });
  });
}

function initializeVoiceRecorder() {
  const recorderPanel = $("[data-voice-recorder]");
  if (!recorderPanel) return;
  const startButton = $("[data-record-start]", recorderPanel);
  const stopButton = $("[data-record-stop]", recorderPanel);
  const status = $("[data-record-status]", recorderPanel);
  const preview = $("[data-record-preview]", recorderPanel);
  const audioInput = $("#id_audio");
  let recorder;
  let mediaStream;
  let chunks = [];
  let objectUrl;

  startButton.addEventListener("click", async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      status.textContent = "Recording is not supported in this browser.";
      return;
    }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"]
        .find((type) => MediaRecorder.isTypeSupported(type));
      recorder = new MediaRecorder(mediaStream, mimeType ? { mimeType } : undefined);
      chunks = [];
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.addEventListener("stop", () => {
        const type = recorder.mimeType || "audio/webm";
        const extension = type.includes("ogg") ? "ogg" : "webm";
        const file = new File(chunks, `voice-note.${extension}`, { type });
        const transfer = new DataTransfer();
        transfer.items.add(file);
        audioInput.files = transfer.files;
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = URL.createObjectURL(file);
        preview.src = objectUrl;
        preview.hidden = false;
        status.textContent = "Recording ready to save.";
        mediaStream.getTracks().forEach((track) => track.stop());
        mediaStream = null;
      }, { once: true });
      recorder.start();
      startButton.disabled = true;
      stopButton.disabled = false;
      status.textContent = "Recording…";
    } catch (error) {
      console.error("Microphone recording failed:", error);
      status.textContent = error.name === "NotAllowedError" ? "Microphone permission was denied." : "Could not start recording.";
    }
  });

  stopButton.addEventListener("click", () => {
    if (recorder?.state === "recording") recorder.stop();
    startButton.disabled = false;
    stopButton.disabled = true;
  });
  window.addEventListener("beforeunload", () => {
    mediaStream?.getTracks().forEach((track) => track.stop());
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  });
}

function initializeReflectionPrompts() {
  const prompts = [
    "What is something you learned about yourself this week?",
    "What felt meaningful today?",
    "What would you like to let go of?",
    "When did you feel most like yourself?",
    "What are you looking forward to, however small?",
    "What kindness did you receive or give?",
  ];
  const display = $("[data-reflection-prompt]");
  const next = $("[data-next-prompt]");
  if (display && next) {
    next.addEventListener("click", () => {
      const current = prompts.indexOf(display.textContent);
      display.textContent = prompts[(current + 1 + Math.floor(Math.random() * (prompts.length - 1))) % prompts.length];
    });
  }
  $$("[data-prompt-fill]").forEach((button) => {
    button.addEventListener("click", () => {
      const promptInput = $("#id_prompt");
      if (promptInput) {
        promptInput.value = button.dataset.promptFill;
        promptInput.focus();
      }
    });
  });
}

function initializeSelectionAndExport() {
  const selectionForm = $("#entry-bulk-select");
  if (!selectionForm) return;
  selectionForm.addEventListener("submit", (event) => {
    const selected = $$('input[name="ids"]:checked[form="entry-bulk-select"]');
    if (!selected.length) return;
    if (selected.length > 200) {
      event.preventDefault();
      showToast("Choose 200 or fewer entries at a time.", "error");
    }
  });
}

function initialize() {
  initializeMessages();
  initializeTheme();
  initializeSidebar();
  initializeClockAndGreeting();
  initializeQuote();
  initializeActivityChart();
  initializeEditor();
  initializeConfirmDialog();
  initializeFetchToggles();
  initializeVoiceRecorder();
  initializeReflectionPrompts();
  initializeSelectionAndExport();

  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey
        && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)
        && !document.activeElement.isContentEditable) {
      const search = $("#global-search-input");
      if (search) {
        event.preventDefault();
        search.focus();
      }
    }
  });
}

document.addEventListener("DOMContentLoaded", initialize);
