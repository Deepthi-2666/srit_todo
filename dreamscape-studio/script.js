"use strict";

const STORAGE = {
    projects: "dreamscape.studio.projects.v1",
    exports: "dreamscape.studio.exports.v1",
    favorites: "dreamscape.studio.favorites.v1",
    history: "dreamscape.studio.history.v1",
    theme: "dreamscape.studio.theme.v1",
};

const EFFECTS = [
    { id: "none", name: "Original", description: "Keep it natural.", icon: "◌" },
    { id: "soft-glow", name: "Soft glow", description: "A gentle cinematic bloom.", icon: "✧" },
    { id: "dreamy-blur", name: "Dreamy blur", description: "A soft-focus daydream.", icon: "☁" },
    { id: "vintage-film", name: "Vintage film", description: "Warm analog nostalgia.", icon: "▧" },
    { id: "light-leaks", name: "Light leaks", description: "A little sun through the lens.", icon: "☼" },
    { id: "film-grain", name: "Film grain", description: "A touch of texture.", icon: "⁙" },
    { id: "sparkle", name: "Sparkle overlay", description: "Twinkle in the small things.", icon: "✦" },
    { id: "bokeh", name: "Bokeh lights", description: "Soft circles of light.", icon: "◉" },
    { id: "slow-motion", name: "Slow motion", description: "Let the moment linger.", icon: "⌁" },
    { id: "cinematic-fade", name: "Cinematic fade", description: "A subtle beginning and end.", icon: "◫" },
    { id: "vhs", name: "VHS aesthetic", description: "A little imperfect, lovely.", icon: "▥" },
    { id: "soft-focus", name: "Soft focus", description: "Dreamy edges, clear heart.", icon: "◎" },
    { id: "lens-flare", name: "Lens flare", description: "A glimmer of light.", icon: "✺" },
];

const FILTERS = [
    { id: "none", name: "Original", emoji: "◌", color: "linear-gradient(135deg,#d9d3df,#f5edf1)" },
    { id: "lavender", name: "Lavender Dreams", emoji: "☾", color: "linear-gradient(135deg,#b8a6d9,#e2d9ec)" },
    { id: "golden", name: "Golden Hour", emoji: "☼", color: "linear-gradient(135deg,#d5a77f,#f4d8b8)" },
    { id: "romance", name: "Soft Romance", emoji: "♡", color: "linear-gradient(135deg,#d9b8c5,#f1dfe4)" },
    { id: "midnight", name: "Midnight Mood", emoji: "✦", color: "linear-gradient(135deg,#45405f,#8c829e)" },
    { id: "vintage", name: "Vintage Memories", emoji: "▧", color: "linear-gradient(135deg,#b59d83,#e3d3bd)" },
    { id: "cloud", name: "Cloud Nine", emoji: "☁", color: "linear-gradient(135deg,#c5d5e5,#f1f3f5)" },
    { id: "pastel", name: "Pastel Paradise", emoji: "✿", color: "linear-gradient(135deg,#c8c0e0,#ead4de)" },
    { id: "cinematic", name: "Cinematic Glow", emoji: "✧", color: "linear-gradient(135deg,#897a9f,#d5c2d4)" },
];

const TEMPLATES = [
    { id: "soft-focus", name: "Soft Focus", subtitle: "A gentle little montage", mood: "dreamy", effect: "soft-glow", filter: "lavender", transition: "fade", tone: "tone-lavender" },
    { id: "golden-hour", name: "Golden Hour", subtitle: "Warm light, slow moments", mood: "warm", effect: "light-leaks", filter: "golden", transition: "crossfade", tone: "tone-peach" },
    { id: "after-hours", name: "After Hours", subtitle: "For evenings to remember", mood: "cinematic", effect: "cinematic-fade", filter: "midnight", transition: "fade", tone: "tone-midnight" },
    { id: "little-archive", name: "Little Archive", subtitle: "A vintage memory reel", mood: "nostalgic", effect: "vintage-film", filter: "vintage", transition: "dissolve", tone: "tone-rose" },
    { id: "cloud-nine", name: "Cloud Nine", subtitle: "Light, airy and full of joy", mood: "airy", effect: "bokeh", filter: "cloud", transition: "crossfade", tone: "tone-mist" },
    { id: "love-notes", name: "Love Notes", subtitle: "A soft-hearted keepsake", mood: "romantic", effect: "sparkle", filter: "romance", transition: "fade", tone: "tone-blue" },
];

const MOOD_PRESETS = {
    dreamy: { effect: "soft-glow", filter: "lavender", intensity: 72, brightness: 103, contrast: 96, saturation: 110, transition: "fade", speed: 0.9 },
    warm: { effect: "light-leaks", filter: "golden", intensity: 68, brightness: 105, contrast: 102, saturation: 112, transition: "crossfade", speed: 1 },
    nostalgic: { effect: "vintage-film", filter: "vintage", intensity: 78, brightness: 101, contrast: 93, saturation: 82, transition: "dissolve", speed: 1 },
    cinematic: { effect: "cinematic-fade", filter: "midnight", intensity: 72, brightness: 96, contrast: 112, saturation: 92, transition: "fade", speed: 1 },
    airy: { effect: "bokeh", filter: "cloud", intensity: 60, brightness: 108, contrast: 94, saturation: 102, transition: "crossfade", speed: 0.95 },
    romantic: { effect: "sparkle", filter: "romance", intensity: 65, brightness: 104, contrast: 95, saturation: 108, transition: "fade", speed: 0.92 },
};

const DEFAULT_SETTINGS = {
    effect: "none",
    filter: "none",
    intensity: 65,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    speed: 1,
    transition: "fade",
    trimStart: 0,
    trimEnd: 0,
    segments: [],
    selectedSegment: 0,
    caption: "",
    captionFont: "serif",
    captionSize: 44,
    captionColor: "#ffffff",
    captionY: 82,
    captionAnimation: "fade",
    captionDuration: 3,
    videoVolume: 0.8,
    musicVolume: 0.45,
    musicFadeIn: 1.5,
    musicFadeOut: 2,
    syncBeats: false,
    overlays: false,
    overlayOpacity: 55,
    muted: false,
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const ui = {
    sidebar: $("#sidebar"),
    stage: $("#preview-stage"),
    canvas: $("#preview-canvas"),
    video: $("#source-video"),
    music: $("#music-audio"),
    toolPanel: $("#tool-panel-content"),
    inspectorTitle: $("#inspector-title"),
    toastRegion: $("#toast-region"),
};
const canvasContext = ui.canvas.getContext("2d", { alpha: false });

let projects = loadJson(STORAGE.projects, []);
let exportedVideos = loadJson(STORAGE.exports, []);
let favoriteEffects = loadJson(STORAGE.favorites, []);
let editingHistory = loadJson(STORAGE.history, []);
let activeProject = null;
let currentTool = "trim";
let currentView = "dashboard";
let currentVideoUrl = "";
let currentMusicUrl = "";
let currentOverlayUrl = "";
let currentOverlayImage = null;
let currentVideoBlob = null;
let currentMusicBlob = null;
let currentOverlayBlob = null;
let currentPreviewEffect = "";
let previewTimer = 0;
let renderFrameRequest = 0;
let autosaveTimer = 0;
let pendingUndoSnapshot = null;
let undoStack = [];
let redoStack = [];
let selectedSegment = 0;
let timelineZoom = 100;
let mediaDatabasePromise = null;
let audioContext = null;
let videoSourceNode = null;
let musicSourceNode = null;
let videoGainNode = null;
let musicGainNode = null;
let mixGainNode = null;
let exportAudioDestination = null;
let exporting = false;
let activeRecorder = null;
let currentExports = [];
let theme = loadJson(STORAGE.theme, "light") === "dark" ? "dark" : "light";

function loadJson(key, fallback) {
    try {
        const value = JSON.parse(localStorage.getItem(key) || "null");
        return value === null ? fallback : value;
    } catch (error) {
        console.error(`Could not read ${key}:`, error);
        return fallback;
    }
}

function saveJson(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        console.error(`Could not save ${key}:`, error);
        toast("Could not save changes in this browser.");
        return false;
    }
}

function makeId() {
    return window.crypto?.randomUUID?.() || `dream-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function clone(value) {
    return JSON.parse(JSON.stringify(value));
}

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[char]);
}

function safeProjectSettings(value) {
    return { ...DEFAULT_SETTINGS, ...(value && typeof value === "object" ? value : {}) };
}

function projectById(id) {
    return projects.find((project) => project.id === id);
}

function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
    const whole = Math.floor(seconds);
    const hours = Math.floor(whole / 3600);
    const minutes = Math.floor((whole % 3600) / 60);
    const remaining = whole % 60;
    return hours
        ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`
        : `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

function prettyDate(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "Just now";
    return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
}

function projectDuration(project) {
    const duration = Number(project?.duration) || 0;
    return duration ? formatTime(duration) : "New edit";
}

function setTheme(next = null) {
    theme = next || (theme === "dark" ? "light" : "dark");
    document.documentElement.dataset.theme = theme;
    const label = theme === "dark" ? "Light room" : "Dark room";
    const icon = theme === "dark" ? "☼" : "☾";
    $("#theme-label").textContent = label;
    $("#theme-icon").textContent = icon;
    $("#theme-toggle").setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    $("#top-theme-toggle").setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    $("#top-theme-toggle").textContent = icon;
    saveJson(STORAGE.theme, theme);
}

function dbOpen() {
    if (mediaDatabasePromise) return mediaDatabasePromise;
    mediaDatabasePromise = new Promise((resolve, reject) => {
        const request = indexedDB.open("DreamscapeStudioMedia", 1);
        request.onupgradeneeded = () => {
            const database = request.result;
            if (!database.objectStoreNames.contains("media")) {
                database.createObjectStore("media", { keyPath: "key" });
            }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error("Could not open browser media storage."));
    });
    return mediaDatabasePromise;
}

async function storeBlob(key, blob, name = "") {
    if (!blob) return;
    const database = await dbOpen();
    await new Promise((resolve, reject) => {
        const transaction = database.transaction("media", "readwrite");
        transaction.objectStore("media").put({ key, blob, name, type: blob.type || "" });
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error("Could not save media in this browser."));
        transaction.onabort = () => reject(transaction.error || new Error("Saving media was cancelled."));
    });
}

async function readBlob(key) {
    if (!key) return null;
    const database = await dbOpen();
    return new Promise((resolve, reject) => {
        const request = database.transaction("media", "readonly").objectStore("media").get(key);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error || new Error("Could not load saved media."));
    });
}

async function saveProjectMedia(key, blob, name) {
    try {
        await storeBlob(key, blob, name);
        return true;
    } catch (error) {
        console.error("Could not persist project media:", error);
        toast("Media storage failed. You can still edit, but this media may not reopen after closing the tab.");
        return false;
    }
}

function scheduleAutosave() {
    if (!activeProject) return;
    $("#autosave-status").classList.add("is-saving");
    $("#autosave-status").lastChild.textContent = " Saving…";
    clearTimeout(autosaveTimer);
    autosaveTimer = window.setTimeout(() => saveProject(false), 350);
}

function saveProject(showMessage = true) {
    if (!activeProject) return;
    activeProject.settings = safeProjectSettings(activeProject.settings);
    activeProject.updatedAt = new Date().toISOString();
    activeProject.duration = Number(ui.video.duration) || activeProject.duration || 0;
    activeProject.hasVideo = Boolean(activeProject.media?.videoKey);
    projects = [activeProject, ...projects.filter((project) => project.id !== activeProject.id)]
        .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
    saveJson(STORAGE.projects, projects);
    $("#autosave-status").classList.remove("is-saving");
    $("#autosave-status").lastChild.textContent = " All changes saved";
    renderProjects();
    renderProjectCount();
    if (showMessage) toast("Project saved to this browser.");
}

function recordHistory(label) {
    if (!activeProject) return;
    editingHistory.unshift({
        id: makeId(),
        projectId: activeProject.id,
        projectName: activeProject.name,
        label,
        at: new Date().toISOString(),
    });
    editingHistory = editingHistory.slice(0, 40);
    saveJson(STORAGE.history, editingHistory);
}

function pushUndo(snapshot = null) {
    if (!activeProject) return;
    const value = snapshot || clone(activeProject.settings);
    undoStack.push(value);
    if (undoStack.length > 40) undoStack.shift();
    redoStack = [];
    updateUndoButtons();
}

function updateUndoButtons() {
    $("#undo-button").disabled = undoStack.length === 0;
    $("#redo-button").disabled = redoStack.length === 0;
}

function applySettings(next, label = "Updated edit", history = true) {
    if (!activeProject) return;
    if (history) pushUndo();
    activeProject.settings = { ...safeProjectSettings(activeProject.settings), ...next };
    if (label) recordHistory(label);
    scheduleAutosave();
    syncSettingsToEditor();
    drawFrame();
    renderTimeline();
    renderToolPanel();
    updateUndoButtons();
}

function undo() {
    if (!activeProject || !undoStack.length) return;
    redoStack.push(clone(activeProject.settings));
    activeProject.settings = undoStack.pop();
    recordHistory("Undid edit");
    scheduleAutosave();
    syncSettingsToEditor();
    drawFrame();
    renderTimeline();
    renderToolPanel();
    updateUndoButtons();
    toast("Last edit undone.");
}

function redo() {
    if (!activeProject || !redoStack.length) return;
    undoStack.push(clone(activeProject.settings));
    activeProject.settings = redoStack.pop();
    recordHistory("Redid edit");
    scheduleAutosave();
    syncSettingsToEditor();
    drawFrame();
    renderTimeline();
    renderToolPanel();
    updateUndoButtons();
    toast("Edit restored.");
}

function toast(message) {
    const item = document.createElement("div");
    item.className = "toast";
    const icon = document.createElement("span");
    icon.className = "toast-icon";
    icon.textContent = "✧";
    const text = document.createElement("span");
    text.className = "toast-message";
    text.textContent = message;
    const close = document.createElement("button");
    close.className = "toast-close";
    close.type = "button";
    close.setAttribute("aria-label", "Dismiss notification");
    close.textContent = "×";
    close.addEventListener("click", () => item.remove(), { once: true });
    item.append(icon, text, close);
    ui.toastRegion.append(item);
    window.setTimeout(() => item.remove(), 4800);
}

function openProjectDialog() {
    $("#project-form").reset();
    $("#project-modal").showModal();
    window.setTimeout(() => $("#project-name-input").focus(), 0);
}

function createProject(name, template = null) {
    const now = new Date().toISOString();
    const project = {
        id: makeId(),
        name: name.trim() || "Untitled Dream",
        createdAt: now,
        updatedAt: now,
        duration: 0,
        hasVideo: false,
        media: { videoKey: "", videoName: "", audioKey: "", audioName: "", imageKey: "", imageName: "" },
        settings: safeProjectSettings(template ? { ...template } : {}),
    };
    projects.unshift(project);
    activeProject = project;
    undoStack = [];
    redoStack = [];
    recordHistory("Created project");
    saveProject(false);
    openEditor();
    toast("A new little story is ready.");
    return project;
}

function openEditor() {
    switchView("editor");
    $("#editor-project-name").textContent = activeProject?.name || "Untitled Dream";
    $("#preview-project-label").textContent = (activeProject?.name || "DREAMSCAPE STUDIO").toUpperCase();
    syncSettingsToEditor();
    renderToolPanel();
    renderTimeline();
    updateUndoButtons();
    drawFrame();
}

function releaseMediaUrls() {
    [currentVideoUrl, currentMusicUrl, currentOverlayUrl].forEach((url) => {
        if (url) URL.revokeObjectURL(url);
    });
    currentVideoUrl = "";
    currentMusicUrl = "";
    currentOverlayUrl = "";
    currentOverlayImage = null;
    currentVideoBlob = null;
    currentMusicBlob = null;
    currentOverlayBlob = null;
    ui.video.pause();
    ui.music.pause();
    ui.video.removeAttribute("src");
    ui.music.removeAttribute("src");
    ui.video.load();
    ui.music.load();
}

async function openSavedProject(projectId) {
    const project = projectById(projectId);
    if (!project) {
        toast("That project is no longer available.");
        return;
    }
    if (activeProject && activeProject.id !== project.id) saveProject(false);
    releaseMediaUrls();
    activeProject = project;
    activeProject.settings = safeProjectSettings(project.settings);
    activeProject.media = activeProject.media || {};
    selectedSegment = Number(activeProject.settings.selectedSegment) || 0;
    undoStack = [];
    redoStack = [];

    try {
        if (activeProject.media.videoKey) {
            const record = await readBlob(activeProject.media.videoKey);
            if (record?.blob) attachVideo(record.blob, record.name || activeProject.media.videoName, false);
            else toast("The saved video file is missing. Re-import it to continue editing.");
        }
        if (activeProject.media.audioKey) {
            const record = await readBlob(activeProject.media.audioKey);
            if (record?.blob) attachMusic(record.blob, record.name || activeProject.media.audioName, false);
        }
        if (activeProject.media.imageKey) {
            const record = await readBlob(activeProject.media.imageKey);
            if (record?.blob) attachOverlay(record.blob, record.name || activeProject.media.imageName, false);
        }
    } catch (error) {
        console.error("Could not restore project media:", error);
        toast("Some project media could not be restored.");
    }
    openEditor();
}

function switchView(view) {
    currentView = view;
    const isEditor = view === "editor";
    $("#dashboard-view").hidden = view !== "dashboard";
    $("#editor-view").hidden = !isEditor;
    $("#library-view").hidden = !["projects", "videos", "templates", "favorites", "history"].includes(view);
    const titles = {
        dashboard: "Dashboard", editor: "Editor", projects: "My projects", videos: "My videos",
        templates: "Saved templates", favorites: "Favourite effects", history: "Editing history",
    };
    $("#view-title").textContent = titles[view] || "Dashboard";
    $$(".nav-item").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
    if (view === "editor") {
        if (!activeProject) createProject("Untitled Dream");
        else renderEditorView();
    } else if (view !== "dashboard") {
        renderLibrary(view);
    }
    closeSidebar();
}

function renderEditorView() {
    $("#editor-project-name").textContent = activeProject?.name || "Untitled Dream";
    $("#preview-project-label").textContent = (activeProject?.name || "DREAMSCAPE STUDIO").toUpperCase();
    syncSettingsToEditor();
    renderToolPanel();
    renderTimeline();
    updateUndoButtons();
    drawFrame();
}

function projectCard(project) {
    const tone = project.tone || ["tone-lavender", "tone-rose", "tone-blue", "tone-midnight", "tone-peach", "tone-mist"][projects.indexOf(project) % 6] || "tone-lavender";
    const videoLabel = project.hasVideo || project.media?.videoKey ? "EDIT IN PROGRESS" : "NEW PROJECT";
    return `<article class="project-card" data-open-project="${escapeHtml(project.id)}" tabindex="0" role="button" aria-label="Open ${escapeHtml(project.name)}">
        <div class="project-thumb ${tone}"><span class="thumb-tag">${videoLabel}</span><span class="thumb-play">▷</span><span class="thumb-duration">${escapeHtml(projectDuration(project))}</span></div>
        <div class="project-info"><div><h3>${escapeHtml(project.name)}</h3><p>Edited ${escapeHtml(prettyDate(project.updatedAt))}</p></div><button class="project-more" type="button" data-project-menu="${escapeHtml(project.id)}" aria-label="Project options">···</button></div>
    </article>`;
}

function renderProjects() {
    $("#project-count").textContent = String(projects.length);
    const recent = $("#recent-projects");
    const items = projects.slice(0, 3);
    recent.innerHTML = items.length
        ? items.map(projectCard).join("")
        : `<div class="empty-projects"><div><strong>Your next story starts here.</strong>Create a project and bring in your first video.<br><button class="button button-secondary" type="button" data-create-project>Create a project</button></div></div>`;
}

function renderProjectCount() {
    $("#project-count").textContent = String(projects.length);
}

function templateCard(template, compact = false) {
    return `<button class="template-card ${template.tone || ""}" type="button" data-template="${escapeHtml(template.id)}">
        <span>${escapeHtml(template.name)}</span><small>${escapeHtml(template.subtitle)}</small>
    </button>`;
}

function renderTemplates() {
    $("#dashboard-templates").innerHTML = TEMPLATES.slice(0, 3).map((template) => templateCard(template, true)).join("");
}

function effectCard(effect, active = false) {
    const favorite = favoriteEffects.includes(effect.id);
    return `<div class="effect-card${active ? " active" : ""}">
        <div class="effect-card-copy"><span class="effect-icon">${effect.icon}</span><strong>${escapeHtml(effect.name)}</strong><small>${escapeHtml(effect.description)}</small></div>
        <div class="effect-card-actions">
            <button type="button" class="mini-action" data-action="preview-effect" data-effect="${effect.id}" title="Preview effect" aria-label="Preview ${escapeHtml(effect.name)}">▷</button>
            <button type="button" class="mini-action apply-effect" data-action="apply-effect" data-effect="${effect.id}" title="Apply effect">Use</button>
            <button type="button" class="mini-action favorite-effect${favorite ? " is-favorite" : ""}" data-action="favorite-effect" data-effect="${effect.id}" aria-label="${favorite ? "Remove from" : "Add to"} favourites">${favorite ? "★" : "☆"}</button>
        </div>
    </div>`;
}

function renderLibrary(view) {
    const data = {
        projects: ["YOUR CREATIVE ARCHIVE", "My projects", "All your ideas, right where you left them."],
        videos: ["READY FOR ANOTHER WATCH", "My videos", "Films you’ve rendered from this browser."],
        templates: ["START WITH A FEELING", "Saved templates", "Local mood presets to help you find your look."],
        favorites: ["YOUR PERSONAL PALETTE", "Favourite effects", "The effects you’ve kept close."],
        history: ["EVERY LITTLE ITERATION", "Editing history", "A recent trail of your creative choices."],
    }[view];
    $("#library-eyebrow").textContent = data[0];
    $("#library-title").textContent = data[1];
    $("#library-description").textContent = data[2];
    const container = $("#library-content");
    if (view === "projects") {
        container.innerHTML = projects.length ? projects.map(projectCard).join("") : libraryEmpty("No projects yet", "Create a new project to start your first edit.");
    } else if (view === "templates") {
        container.innerHTML = TEMPLATES.map((template) => templateCard(template)).join("");
    } else if (view === "favorites") {
        const favorites = EFFECTS.filter((effect) => favoriteEffects.includes(effect.id));
        container.innerHTML = favorites.length
            ? favorites.map((effect) => effectCard(effect, true)).join("")
            : libraryEmpty("Nothing saved just yet", "Star an effect in the editor and it’ll live here.");
    } else if (view === "history") {
        const entries = editingHistory.slice(0, 20);
        container.innerHTML = entries.length ? entries.map(historyCard).join("") : libraryEmpty("A blank slate", "Your project edits will appear here as you go.");
    } else if (view === "videos") {
        renderExportLibrary(container);
    }
}

function libraryEmpty(title, message) {
    return `<div class="empty-projects library-empty"><div><strong>${escapeHtml(title)}</strong>${escapeHtml(message)}</div></div>`;
}

function historyCard(entry) {
    return `<article class="history-card"><span class="history-icon">✧</span><div><strong>${escapeHtml(entry.label)}</strong><span>${escapeHtml(entry.projectName || "Dreamscape project")}</span></div><time>${escapeHtml(prettyDate(entry.at))}</time></article>`;
}

async function renderExportLibrary(container) {
    if (!exportedVideos.length) {
        container.innerHTML = libraryEmpty("No exported films yet", "When you render a video, it’ll be saved here for this browser.");
        return;
    }
    container.innerHTML = `<div class="empty-projects">Loading your films…</div>`;
    const cards = [];
    for (const item of exportedVideos) {
        let url = "";
        try {
            const record = await readBlob(item.key);
            if (record?.blob) {
                const blobUrl = URL.createObjectURL(record.blob);
                currentExports.push(blobUrl);
                url = blobUrl;
            }
        } catch (error) {
            console.error("Could not read exported video:", error);
        }
        cards.push(`<article class="project-card exported-card"><div class="project-thumb tone-midnight"><span class="thumb-tag">EXPORTED FILM</span><span class="thumb-play">✦</span><span class="thumb-duration">${escapeHtml(item.format || "Video")}</span></div><div class="project-info"><div><h3>${escapeHtml(item.name)}</h3><p>${escapeHtml(prettyDate(item.createdAt))}</p></div>${url ? `<a class="download-link" href="${url}" download="${escapeHtml(item.fileName)}" aria-label="Download ${escapeHtml(item.name)}">↓</a>` : `<span class="missing-media">Unavailable</span>`}</div></article>`);
    }
    if (currentView === "videos") container.innerHTML = cards.join("");
}

function initProjectMedia(project) {
    project.media = project.media || { videoKey: "", videoName: "", audioKey: "", audioName: "", imageKey: "", imageName: "" };
    for (const key of ["videoKey", "videoName", "audioKey", "audioName", "imageKey", "imageName"]) {
        if (typeof project.media[key] !== "string") project.media[key] = "";
    }
}

function defaultProjectName(fileName) {
    const clean = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
    return clean ? clean.slice(0, 56) : "Untitled Dream";
}

function setProjectVideo(file) {
    if (!file) return;
    if (!file.type.startsWith("video/") && !/\.(mp4|webm|mov|ogv)$/i.test(file.name)) {
        toast("Choose a supported video file such as MP4, WebM, MOV or OGV.");
        return;
    }
    if (!activeProject) createProject(defaultProjectName(file.name));
    attachVideo(file, file.name, true);
    switchView("editor");
    toast(`“${file.name}” is ready to edit.`);
}

function attachVideo(blob, name, persist) {
    releaseVideoUrl();
    currentVideoBlob = blob;
    currentVideoUrl = URL.createObjectURL(blob);
    ui.video.src = currentVideoUrl;
    ui.video.load();
    ui.video.addEventListener("loadedmetadata", onVideoMetadata, { once: true });
    ui.video.addEventListener("error", onVideoError, { once: true });
    initProjectMedia(activeProject);
    activeProject.media.videoKey = `video:${activeProject.id}`;
    activeProject.media.videoName = name;
    activeProject.hasVideo = true;
    activeProject.name = activeProject.name === "Untitled Dream" ? defaultProjectName(name) : activeProject.name;
    $("#editor-project-name").textContent = activeProject.name;
    $("#preview-project-label").textContent = activeProject.name.toUpperCase();
    $("#preview-empty").hidden = true;
    if (persist) saveProjectMedia(activeProject.media.videoKey, blob, name);
    scheduleAutosave();
    if (persist) recordHistory(`Imported ${name}`);
}

function releaseVideoUrl() {
    if (currentVideoUrl) URL.revokeObjectURL(currentVideoUrl);
    currentVideoUrl = "";
    ui.video.pause();
    ui.video.removeAttribute("src");
    ui.video.load();
}

function onVideoMetadata() {
    if (!activeProject) return;
    const duration = Number(ui.video.duration) || 0;
    activeProject.duration = duration;
    const settings = activeProject.settings;
    const previousEnd = Number(settings.trimEnd);
    settings.trimStart = Math.min(Number(settings.trimStart) || 0, duration);
    settings.trimEnd = previousEnd > 0 ? Math.min(previousEnd, duration) : duration;
    if (settings.trimEnd <= settings.trimStart) {
        settings.trimStart = 0;
        settings.trimEnd = duration;
    }
    if (!Array.isArray(settings.segments) || !settings.segments.length) {
        settings.segments = [{ start: settings.trimStart, end: settings.trimEnd }];
    } else {
        settings.segments = settings.segments
            .map((segment) => ({ start: Math.max(settings.trimStart, Number(segment.start) || 0), end: Math.min(settings.trimEnd, Number(segment.end) || 0) }))
            .filter((segment) => segment.end > segment.start);
        if (!settings.segments.length) settings.segments = [{ start: settings.trimStart, end: settings.trimEnd }];
    }
    $("#preview-empty").hidden = true;
    syncSettingsToEditor();
    renderTimeline();
    drawFrame();
    saveProject(false);
}

function onVideoError() {
    $("#preview-empty").hidden = false;
    toast("This browser could not decode that video. Try MP4 (H.264) or WebM.");
}

function setMusicFile(file) {
    if (!file) return;
    if (!file.type.startsWith("audio/") && !/\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name)) {
        toast("Choose a supported audio file.");
        return;
    }
    if (!activeProject) createProject("Untitled Dream");
    attachMusic(file, file.name, true);
}

function attachMusic(blob, name, persist) {
    if (currentMusicUrl) URL.revokeObjectURL(currentMusicUrl);
    currentMusicBlob = blob;
    currentMusicUrl = URL.createObjectURL(blob);
    ui.music.src = currentMusicUrl;
    ui.music.loop = true;
    ui.music.load();
    initProjectMedia(activeProject);
    activeProject.media.audioKey = `audio:${activeProject.id}`;
    activeProject.media.audioName = name;
    if (persist) saveProjectMedia(activeProject.media.audioKey, blob, name);
    $("#audio-clip-label").textContent = name;
    $("#audio-clip").classList.add("has-audio");
    scheduleAutosave();
    if (persist) {
        recordHistory(`Added music: ${name}`);
        toast("Your soundtrack is in.");
    }
    ensureAudioGraph().catch((error) => console.error("Audio preview setup failed:", error));
    renderToolPanel();
}

function attachOverlay(blob, name, persist) {
    if (currentOverlayUrl) URL.revokeObjectURL(currentOverlayUrl);
    currentOverlayBlob = blob;
    currentOverlayUrl = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => {
        currentOverlayImage = image;
        drawFrame();
    };
    image.onerror = () => toast("That image could not be opened.");
    image.src = currentOverlayUrl;
    initProjectMedia(activeProject);
    activeProject.media.imageKey = `image:${activeProject.id}`;
    activeProject.media.imageName = name;
    activeProject.settings.overlays = true;
    if (persist) saveProjectMedia(activeProject.media.imageKey, blob, name);
    scheduleAutosave();
    if (persist) {
        recordHistory(`Added overlay: ${name}`);
        toast("Overlay added to your canvas.");
    }
    renderToolPanel();
}

function currentSegments() {
    if (!activeProject) return [];
    const settings = safeProjectSettings(activeProject.settings);
    const segments = Array.isArray(settings.segments) ? settings.segments : [];
    return segments.filter((segment) => Number(segment.end) > Number(segment.start))
        .map((segment) => ({ start: Number(segment.start), end: Number(segment.end) }))
        .sort((a, b) => a.start - b.start);
}

function renderTimeline() {
    const duration = Number(ui.video.duration) || Number(activeProject?.duration) || 0;
    const settings = activeProject?.settings || DEFAULT_SETTINGS;
    const start = Math.max(0, Number(settings.trimStart) || 0);
    const end = Number(settings.trimEnd) > start ? Number(settings.trimEnd) : duration;
    const span = Math.max(.01, end - start);
    const segments = currentSegments();
    const lane = $("#video-clip-lane");
    const timelineRuler = $("#timeline-ruler");
    const laneWidth = Math.max(100, timelineZoom);
    $$(".track-row").forEach((row) => row.style.minWidth = `${Math.max(500, laneWidth * 5.78)}px`);
    timelineRuler.style.width = `calc(${laneWidth}% - 0px)`;
    $("#zoom-label").textContent = `${timelineZoom}%`;

    lane.innerHTML = segments.map((segment, index) => {
        const left = Math.max(0, ((segment.start - start) / span) * 100);
        const width = Math.max(1.2, ((segment.end - segment.start) / span) * 100);
        return `<button type="button" class="video-segment${index === selectedSegment ? " selected" : ""}" data-segment="${index}" draggable="true" style="left:${left}%;width:${width}%" title="${formatTime(segment.start)}–${formatTime(segment.end)}">${activeProject?.media?.videoName ? escapeHtml(activeProject.media.videoName) : "Video clip"}</button>`;
    }).join("");

    const playheadPosition = duration ? Math.min(100, Math.max(0, (ui.video.currentTime / duration) * 100)) : 0;
    $("#playhead").style.left = `${playheadPosition}%`;
    const seek = $("#seek-slider");
    const scrub = $("#timeline-scrub");
    seek.max = String(duration || 100);
    seek.value = String(duration ? Math.min(duration, ui.video.currentTime || 0) : 0);
    scrub.max = String(duration || 100);
    scrub.value = String(duration ? Math.min(duration, ui.video.currentTime || 0) : 0);
    if (duration) {
        const ticks = 8;
        timelineRuler.innerHTML = Array.from({ length: ticks + 1 }, (_, index) =>
            `<span class="ruler-tick" style="left:${index / ticks * 100}%">${formatTime(duration * index / ticks)}</span>`).join("");
    } else {
        timelineRuler.innerHTML = `<span class="ruler-tick" style="left:0">00:00</span><span class="ruler-tick" style="left:90%">00:00</span>`;
    }

    const first = segments[0];
    const last = segments[segments.length - 1];
    if (duration && first && last) {
        const startPercent = Math.min(100, Math.max(0, (first.start / duration) * 100));
        const endPercent = Math.min(100, Math.max(0, (last.end / duration) * 100));
        lane.insertAdjacentHTML("beforeend", `<button class="trim-handle trim-start" type="button" data-trim-handle="start" style="left:${startPercent}%" aria-label="Drag trim start"></button><button class="trim-handle trim-end" type="button" data-trim-handle="end" style="left:${endPercent}%" aria-label="Drag trim end"></button>`);
    }
    $("#audio-clip").style.width = activeProject?.media?.audioKey ? "100%" : "100%";
    $("#text-clip").style.display = settings.caption ? "flex" : "none";
}

function switchTool(tool) {
    currentTool = tool;
    $$(".tool-button").forEach((button) => button.classList.toggle("active", button.dataset.tool === tool));
    renderToolPanel();
}

function sliderControl(label, setting, min, max, step, value, suffix = "") {
    return `<label class="control-label" for="setting-${setting}"><span>${label}</span><output id="output-${setting}">${value}${suffix}</output></label><input class="panel-range" id="setting-${setting}" data-setting="${setting}" type="range" min="${min}" max="${max}" step="${step}" value="${value}">`;
}

function effectPanel(settings) {
    return `<p class="tool-intro">Try a preview, then apply the look that feels right.</p>
        <div class="effect-grid">${EFFECTS.slice(1).map((effect) => `<div class="effect-card${settings.effect === effect.id ? " active" : ""}">
            <div class="effect-card-copy"><span class="effect-icon">${effect.icon}</span><strong>${escapeHtml(effect.name)}</strong><small>${escapeHtml(effect.description)}</small></div>
            <div class="effect-card-actions"><button type="button" class="mini-action" data-action="preview-effect" data-effect="${effect.id}" title="Preview effect" aria-label="Preview ${escapeHtml(effect.name)}">▷</button><button type="button" class="mini-action apply-effect" data-action="apply-effect" data-effect="${effect.id}">Use</button><button type="button" class="mini-action favorite-effect${favoriteEffects.includes(effect.id) ? " is-favorite" : ""}" data-action="favorite-effect" data-effect="${effect.id}" aria-label="${favoriteEffects.includes(effect.id) ? "Remove from" : "Add to"} favourites">${favoriteEffects.includes(effect.id) ? "★" : "☆"}</button></div>
        </div>`).join("")}</div>
        ${sliderControl("Effect intensity", "intensity", 0, 100, 1, settings.intensity, "%")}
        <p class="panel-help">Preview is temporary. Choose Use to save an effect to your edit.</p>`;
}

function filterPanel(settings) {
    return `<p class="tool-intro">Choose a color story. Adjust its intensity to make it your own.</p>
        <div class="filter-presets">${FILTERS.map((filter) => `<button type="button" class="filter-preset${settings.filter === filter.id ? " active" : ""}" style="--filter-color:${filter.color}" data-action="apply-filter" data-filter="${filter.id}"><strong>${filter.emoji} ${escapeHtml(filter.name)}</strong><small>${settings.filter === filter.id ? "Selected" : "Apply preset"}</small></button>`).join("")}</div>
        ${sliderControl("Filter intensity", "intensity", 0, 100, 1, settings.intensity, "%")}
        <hr class="panel-divider">
        <label class="control-label" for="mood-select"><span>Local mood suggestion</span></label>
        <select id="mood-select" class="panel-select"><option value="">Choose a mood…</option>${Object.keys(MOOD_PRESETS).map((mood) => `<option value="${mood}">${mood[0].toUpperCase()}${mood.slice(1)}</option>`).join("")}</select>
        <div class="panel-button-row"><button class="panel-button primary" type="button" data-action="suggest-mood">✧ Suggest a look</button></div>
        <p class="panel-help">Suggestions run locally from built-in presets; no footage is uploaded.</p>`;
}

function renderToolPanel() {
    if (!activeProject) return;
    const settings = safeProjectSettings(activeProject.settings);
    const titles = {
        trim: "Trim & split", transitions: "Transitions", effects: "Dreamy effects", filters: "Filter collection",
        text: "Text & captions", audio: "Music & audio", overlays: "Image overlays", color: "Colour adjustment", speed: "Speed control",
    };
    ui.inspectorTitle.textContent = titles[currentTool] || "Editing tools";
    const duration = Number(ui.video.duration) || Number(activeProject.duration) || 0;
    const start = Number(settings.trimStart) || 0;
    const end = Number(settings.trimEnd) || duration;
    const selected = currentSegments()[selectedSegment];
    let markup = "";

    if (currentTool === "trim") {
        markup = `<p class="tool-intro">Set your in and out points, then split or remove a moment from the cut.</p>
            <div class="range-pair">
                <label class="field-label">In · seconds<input class="panel-input" data-setting="trimStart" id="setting-trimStart" type="number" min="0" max="${duration}" step="0.1" value="${start.toFixed(1)}"></label>
                <label class="field-label">Out · seconds<input class="panel-input" data-setting="trimEnd" id="setting-trimEnd" type="number" min="0" max="${duration}" step="0.1" value="${end.toFixed(1)}"></label>
            </div>
            <div class="panel-button-row"><button class="panel-button" type="button" data-action="mark-in">Set in at playhead</button><button class="panel-button" type="button" data-action="mark-out">Set out at playhead</button></div>
            <hr class="panel-divider"><p class="control-label"><span>Kept clips</span><output>${currentSegments().length}</output></p>
            <div class="clip-list">${currentSegments().map((segment, index) => `<div class="clip-list-item"><span>${index === selectedSegment ? "● " : ""}Clip ${index + 1} · ${formatTime(segment.start)}–${formatTime(segment.end)}</span><button type="button" data-action="select-segment" data-segment="${index}" aria-label="Select clip ${index + 1}">↗</button></div>`).join("") || '<p class="panel-help">Split the video at the playhead to create clip segments.</p>'}</div>
            <div class="panel-button-row"><button class="panel-button primary" type="button" data-action="split">✂ Split at playhead</button><button class="panel-button" type="button" data-action="delete-segment"${currentSegments().length < 2 || !selected ? " disabled" : ""}>Remove selected clip</button></div>
            <p class="panel-help">Drag a clip on the timeline to reposition it. Removing a split clip excludes that part from the export.</p>`;
    } else if (currentTool === "transitions") {
        markup = `<p class="tool-intro">Add a soft beginning and ending to the kept clips.</p>
            <label class="control-label" for="setting-transition"><span>Transition style</span></label>
            <select class="panel-select" id="setting-transition" data-setting="transition"><option value="none"${settings.transition === "none" ? " selected" : ""}>No transition</option><option value="fade"${settings.transition === "fade" ? " selected" : ""}>Cinematic fade</option><option value="crossfade"${settings.transition === "crossfade" ? " selected" : ""}>Soft crossfade</option><option value="dissolve"${settings.transition === "dissolve" ? " selected" : ""}>Dream dissolve</option></select>
            ${sliderControl("Transition duration", "transitionDuration", 0.2, 2.5, 0.1, settings.transitionDuration || 0.7, "s")}
            <div class="mood-result">Transitions are rendered at each kept clip boundary during preview and export.</div>
            <div class="panel-button-row"><button class="panel-button" type="button" data-action="split">✂ Split at playhead</button></div>`;
    } else if (currentTool === "effects") {
        markup = effectPanel(settings);
    } else if (currentTool === "filters") {
        markup = filterPanel(settings);
    } else if (currentTool === "text") {
        markup = `<p class="tool-intro">Add a title or a line you want to remember.</p>
            <label class="control-label" for="setting-caption"><span>Caption</span></label><input class="panel-input" id="setting-caption" data-setting="caption" maxlength="100" placeholder="A little moment in time..." value="${escapeHtml(settings.caption)}">
            <label class="control-label" for="setting-captionFont"><span>Typeface</span></label><select class="panel-select" id="setting-captionFont" data-setting="captionFont"><option value="serif"${settings.captionFont === "serif" ? " selected" : ""}>Dreamy serif</option><option value="sans"${settings.captionFont === "sans" ? " selected" : ""}>Modern sans</option><option value="script"${settings.captionFont === "script" ? " selected" : ""}>Soft script</option></select>
            ${sliderControl("Type size", "captionSize", 18, 110, 1, settings.captionSize, "px")}
            <div class="range-pair"><label class="field-label">Text colour<input class="panel-color" type="color" data-setting="captionColor" value="${escapeHtml(settings.captionColor)}"></label><label class="field-label">Position<select class="panel-select" data-setting="captionY"><option value="72"${Number(settings.captionY) === 72 ? " selected" : ""}>Upper</option><option value="82"${Number(settings.captionY) === 82 ? " selected" : ""}>Center</option><option value="92"${Number(settings.captionY) === 92 ? " selected" : ""}>Lower</option></select></label></div>
            <label class="control-label" for="setting-captionAnimation"><span>Animation</span></label><select class="panel-select" id="setting-captionAnimation" data-setting="captionAnimation"><option value="fade"${settings.captionAnimation === "fade" ? " selected" : ""}>Fade in</option><option value="typewriter"${settings.captionAnimation === "typewriter" ? " selected" : ""}>Typewriter</option><option value="float"${settings.captionAnimation === "float" ? " selected" : ""}>Floating text</option><option value="glow"${settings.captionAnimation === "glow" ? " selected" : ""}>Glowing captions</option><option value="blur"${settings.captionAnimation === "blur" ? " selected" : ""}>Blur reveal</option><option value="slide"${settings.captionAnimation === "slide" ? " selected" : ""}>Slide in</option></select>
            ${sliderControl("Animation duration", "captionDuration", 0.5, 8, 0.1, settings.captionDuration, "s")}`;
    } else if (currentTool === "audio") {
        markup = `<p class="tool-intro">Give the scene a soundtrack. Audio stays in this browser.</p>
            <div class="audio-file-card"><span>♫</span><div><strong>${escapeHtml(activeProject.media?.audioName || "No music added")}</strong><small>${activeProject.media?.audioName ? "Soundtrack ready" : "Choose an audio file"}</small></div></div>
            <div class="panel-button-row"><button class="panel-button primary" type="button" data-action="choose-audio">＋ Add music</button><button class="panel-button" type="button" data-action="preview-audio"${activeProject.media?.audioKey ? "" : " disabled"}>▷ Preview</button><button class="panel-button" type="button" data-action="remove-audio"${activeProject.media?.audioKey ? "" : " disabled"}>Remove</button></div>
            ${sliderControl("Music volume", "musicVolume", 0, 1, 0.01, settings.musicVolume, "%")}
            ${sliderControl("Fade in", "musicFadeIn", 0, 8, 0.1, settings.musicFadeIn, "s")}
            ${sliderControl("Fade out", "musicFadeOut", 0, 8, 0.1, settings.musicFadeOut, "s")}
            <label class="switch-row"><input type="checkbox" data-setting="syncBeats"${settings.syncBeats ? " checked" : ""}> Mark beat at the playhead for editing</label>
            <div class="panel-button-row"><button class="panel-button" type="button" data-action="mark-beat">＋ Add beat marker</button></div>
            <p class="panel-help">${settings.beatMarkers?.length || 0} beat marker${settings.beatMarkers?.length === 1 ? "" : "s"} added. Markers are local and editable.</p>`;
    } else if (currentTool === "overlays") {
        markup = `<p class="tool-intro">Layer a still image above your footage, or add a soft sparkle layer.</p>
            <div class="audio-file-card"><span>▧</span><div><strong>${escapeHtml(activeProject.media?.imageName || "No image overlay")}</strong><small>PNG, JPG, WebP and other browser image formats</small></div></div>
            <div class="panel-button-row"><button class="panel-button primary" type="button" data-action="choose-image">＋ Upload overlay</button><button class="panel-button" type="button" data-action="remove-image"${activeProject.media?.imageKey ? "" : " disabled"}>Remove image</button></div>
            <label class="switch-row"><input type="checkbox" data-setting="overlays"${settings.overlays ? " checked" : ""}> Enable image overlay</label>
            ${sliderControl("Overlay opacity", "overlayOpacity", 0, 100, 1, settings.overlayOpacity, "%")}
            <label class="switch-row"><input type="checkbox" data-setting="sparkleOverlay"${settings.sparkleOverlay ? " checked" : ""}> Add subtle sparkle accents</label>`;
    } else if (currentTool === "color") {
        markup = `<p class="tool-intro">A little adjustment can change the feeling of a whole scene.</p>
            ${sliderControl("Brightness", "brightness", 50, 150, 1, settings.brightness, "%")}
            ${sliderControl("Contrast", "contrast", 50, 150, 1, settings.contrast, "%")}
            ${sliderControl("Saturation", "saturation", 0, 180, 1, settings.saturation, "%")}
            <div class="panel-button-row"><button class="panel-button" type="button" data-action="reset-color">Reset colour</button></div>`;
    } else if (currentTool === "speed") {
        markup = `<p class="tool-intro">Slow down a beautiful second or give the montage a little lift.</p>
            ${sliderControl("Playback speed", "speed", 0.25, 2, 0.05, Number(settings.speed).toFixed(2), "×")}
            <div class="panel-button-row">${[0.5, 0.75, 1, 1.25, 1.5, 2].map((speed) => `<button class="panel-button" type="button" data-action="set-speed" data-speed="${speed}">${speed}×</button>`).join("")}</div>
            <p class="panel-help">Slow motion records at the selected playback rate. Export duration reflects your edit.</p>`;
    }
    ui.toolPanel.innerHTML = markup;
    $("#undo-button").disabled = undoStack.length === 0;
    $("#redo-button").disabled = redoStack.length === 0;
}

function syncSettingsToEditor() {
    if (!activeProject) return;
    const settings = safeProjectSettings(activeProject.settings);
    activeProject.settings = settings;
    $("#editor-project-name").textContent = activeProject.name;
    $("#preview-project-label").textContent = activeProject.name.toUpperCase();
    $("#duration-time").textContent = formatTime(Number(ui.video.duration) || activeProject.duration || 0);
    $("#preview-empty").hidden = Boolean(ui.video.src && Number(ui.video.readyState) >= 1);
    $("#audio-clip-label").textContent = activeProject.media?.audioName || "Add a song to set the mood";
    $("#audio-clip").classList.toggle("has-audio", Boolean(activeProject.media?.audioKey));
    $("#text-clip-label").textContent = settings.caption || "Your title appears here";
    $("#video-volume").value = settings.muted ? "0" : String(settings.videoVolume);
    $("#mute-button").textContent = settings.muted ? "♩" : "♫";
    $("#playback-speed-label").textContent = `${Number(settings.speed).toFixed(1)}×`;
    applyPlaybackSpeed();
    updateGains();
    const resolution = $("#export-resolution").value || "1080";
    $("#preview-resolution").textContent = resolution === "2160" ? "4K" : `${resolution}p`;
}

function settingValue(element) {
    if (element.type === "checkbox") return element.checked;
    if (element.type === "range" || element.type === "number") return Number(element.value);
    if (element.dataset.setting === "captionY") return Number(element.value);
    return element.value;
}

function updateSettingFromElement(element) {
    if (!activeProject || !element.dataset.setting) return;
    if (!pendingUndoSnapshot) pendingUndoSnapshot = clone(activeProject.settings);
    const key = element.dataset.setting;
    const value = settingValue(element);
    activeProject.settings[key] = value;
    const output = $(`#output-${key}`);
    if (output) {
        const suffix = key === "speed" ? "×" : ["intensity", "brightness", "contrast", "saturation", "musicVolume", "overlayOpacity"].includes(key) ? "%" : key.startsWith("musicFade") || key.startsWith("transition") || key.startsWith("captionDuration") ? "s" : key === "captionSize" ? "px" : "";
        output.textContent = `${value}${suffix}`;
    }
    if (key === "trimStart" || key === "trimEnd") clampTrimValues(key);
    if (key === "speed") applyPlaybackSpeed();
    if (key === "videoVolume") {
        activeProject.settings.muted = Number(value) === 0;
        updateGains();
    }
    if (key === "musicVolume" || key === "musicFadeIn" || key === "musicFadeOut" || key === "muted") updateGains();
    $("#text-clip-label").textContent = activeProject.settings.caption || "Your title appears here";
    drawFrame();
    renderTimeline();
}

function finishSettingEdit() {
    if (!activeProject || !pendingUndoSnapshot) return;
    undoStack.push(pendingUndoSnapshot);
    if (undoStack.length > 40) undoStack.shift();
    redoStack = [];
    pendingUndoSnapshot = null;
    recordHistory("Adjusted " + (currentTool === "color" ? "colour" : currentTool));
    scheduleAutosave();
    updateUndoButtons();
}

function clampTrimValues(changedKey) {
    const settings = activeProject.settings;
    const duration = Number(ui.video.duration) || Number(activeProject.duration) || 0;
    settings.trimStart = Math.max(0, Math.min(Number(settings.trimStart) || 0, duration));
    settings.trimEnd = Math.max(0, Math.min(Number(settings.trimEnd) || duration, duration));
    if (settings.trimEnd <= settings.trimStart) {
        if (changedKey === "trimStart") settings.trimStart = Math.max(0, settings.trimEnd - .1);
        else settings.trimEnd = Math.min(duration, settings.trimStart + .1);
    }
    const segments = currentSegments();
    if (!segments.length || segments.length === 1) {
        settings.segments = [{ start: settings.trimStart, end: settings.trimEnd }];
    } else {
        const first = segments[0];
        const last = segments[segments.length - 1];
        first.start = settings.trimStart;
        last.end = settings.trimEnd;
        settings.segments = segments.filter((segment) => segment.end > segment.start);
    }
    const startInput = $("#setting-trimStart", ui.toolPanel);
    const endInput = $("#setting-trimEnd", ui.toolPanel);
    if (startInput) startInput.value = settings.trimStart.toFixed(1);
    if (endInput) endInput.value = settings.trimEnd.toFixed(1);
}

function applyPlaybackSpeed() {
    const requestedSpeed = Number(activeProject?.settings?.speed) || 1;
    const speed = activeProject?.settings?.effect === "slow-motion" ? Math.min(requestedSpeed, .5) : requestedSpeed;
    ui.video.playbackRate = speed;
    ui.music.playbackRate = speed;
    $("#playback-speed-label").textContent = `${speed.toFixed(1)}×`;
}

function ensureAudioGraph() {
    if (audioContext) return Promise.resolve(audioContext);
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return Promise.reject(new Error("This browser does not support audio mixing for video export."));
    audioContext = new AudioContextClass();
    exportAudioDestination = audioContext.createMediaStreamDestination();
    mixGainNode = audioContext.createGain();
    videoGainNode = audioContext.createGain();
    musicGainNode = audioContext.createGain();
    videoSourceNode = audioContext.createMediaElementSource(ui.video);
    musicSourceNode = audioContext.createMediaElementSource(ui.music);
    videoSourceNode.connect(videoGainNode);
    musicSourceNode.connect(musicGainNode);
    videoGainNode.connect(mixGainNode);
    musicGainNode.connect(mixGainNode);
    mixGainNode.connect(audioContext.destination);
    mixGainNode.connect(exportAudioDestination);
    updateGains();
    return audioContext.resume().then(() => audioContext);
}

function updateGains() {
    if (!audioContext || !activeProject) return;
    const settings = activeProject.settings;
    const now = audioContext.currentTime;
    videoGainNode.gain.setTargetAtTime(settings.muted ? 0 : Number(settings.videoVolume) || 0, now, .03);
    const musicLevel = settings.muted ? 0 : Number(settings.musicVolume) || 0;
    musicGainNode.gain.setTargetAtTime(musicLevel, now, .03);
}

function updateFadeLevels() {
    if (!audioContext || !activeProject || !ui.music.src || ui.music.paused) return;
    const settings = activeProject.settings;
    const elapsed = ui.video.currentTime - (Number(settings.trimStart) || 0);
    const clipDuration = Math.max(.1, (Number(settings.trimEnd) || ui.video.duration) - (Number(settings.trimStart) || 0));
    const fadeIn = Math.max(.01, Number(settings.musicFadeIn) || 0);
    const fadeOut = Math.max(.01, Number(settings.musicFadeOut) || 0);
    let envelope = 1;
    if (settings.musicFadeIn > 0 && elapsed < fadeIn) envelope = Math.min(envelope, Math.max(0, elapsed / fadeIn));
    if (settings.musicFadeOut > 0 && elapsed > clipDuration - fadeOut) envelope = Math.min(envelope, Math.max(0, (clipDuration - elapsed) / fadeOut));
    const level = settings.muted ? 0 : (Number(settings.musicVolume) || 0) * envelope;
    musicGainNode.gain.setTargetAtTime(level, audioContext.currentTime, .05);
}

function canvasFilters(time, settings, previewOnly = false) {
    const effectId = previewOnly ? (currentPreviewEffect || settings.effect) : settings.effect;
    const filterId = settings.filter;
    const intensity = Math.max(0, Math.min(1, Number(settings.intensity) / 100));
    let brightness = Number(settings.brightness) || 100;
    let contrast = Number(settings.contrast) || 100;
    let saturation = Number(settings.saturation) || 100;
    let sepia = 0;
    let blur = 0;
    let hue = 0;

    const filterAdjustments = {
        lavender: { brightness: 104, contrast: 96, saturation: 112, hue: 0 },
        golden: { brightness: 106, contrast: 104, saturation: 115, hue: -5, sepia: .18 },
        romance: { brightness: 105, contrast: 94, saturation: 105, hue: -4, sepia: .08 },
        midnight: { brightness: 86, contrast: 116, saturation: 91, hue: 5 },
        vintage: { brightness: 101, contrast: 92, saturation: 77, hue: -8, sepia: .28 },
        cloud: { brightness: 110, contrast: 91, saturation: 90, hue: 0 },
        pastel: { brightness: 108, contrast: 89, saturation: 108, hue: 4 },
        cinematic: { brightness: 99, contrast: 112, saturation: 103, hue: -2 },
    };
    const adjustment = filterAdjustments[filterId];
    if (adjustment) {
        brightness *= 1 + ((adjustment.brightness / 100) - 1) * intensity;
        contrast *= 1 + ((adjustment.contrast / 100) - 1) * intensity;
        saturation *= 1 + ((adjustment.saturation / 100) - 1) * intensity;
        hue += adjustment.hue * intensity;
        sepia = adjustment.sepia * intensity;
    }
    if (effectId === "soft-glow") {
        brightness *= 1 + .11 * intensity;
        saturation *= 1 + .1 * intensity;
    } else if (effectId === "dreamy-blur" || effectId === "soft-focus") {
        blur = .3 + 2.2 * intensity;
        brightness *= 1 + .04 * intensity;
    } else if (effectId === "vintage-film") {
        sepia = Math.max(sepia, .22 * intensity);
        saturation *= 1 - .2 * intensity;
        contrast *= 1 - .06 * intensity;
    } else if (effectId === "vhs") {
        saturation *= 1 - .15 * intensity;
        contrast *= 1 + .05 * intensity;
    } else if (effectId === "light-leaks" || effectId === "lens-flare") {
        brightness *= 1 + .05 * intensity;
    }
    const filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) sepia(${sepia}) hue-rotate(${hue}deg) blur(${blur}px)`;
    return { filter, effectId, intensity };
}

function drawFitImage(context, source, width, height) {
    const sourceWidth = source.videoWidth || source.naturalWidth || width;
    const sourceHeight = source.videoHeight || source.naturalHeight || height;
    if (!sourceWidth || !sourceHeight) return;
    const scale = Math.min(width / sourceWidth, height / sourceHeight);
    const drawWidth = sourceWidth * scale;
    const drawHeight = sourceHeight * scale;
    context.drawImage(source, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
}

function drawDecorations(context, width, height, effectId, intensity, time) {
    if (effectId === "light-leaks") {
        const glow = context.createRadialGradient(width * .86, height * .12, 0, width * .86, height * .12, width * .62);
        glow.addColorStop(0, `rgba(255,224,205,${.33 * intensity})`);
        glow.addColorStop(.34, `rgba(229,192,226,${.16 * intensity})`);
        glow.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = glow;
        context.fillRect(0, 0, width, height);
    }
    if (effectId === "lens-flare") {
        const x = width * .78;
        const y = height * .16;
        const flare = context.createRadialGradient(x, y, 0, x, y, width * .35);
        flare.addColorStop(0, `rgba(255,247,224,${.38 * intensity})`);
        flare.addColorStop(.04, `rgba(255,242,219,${.23 * intensity})`);
        flare.addColorStop(1, "rgba(255,255,255,0)");
        context.fillStyle = flare;
        context.fillRect(0, 0, width, height);
    }
    if (effectId === "bokeh") {
        const points = [[.2, .28, 38], [.81, .34, 60], [.15, .76, 52], [.72, .79, 35]];
        points.forEach(([x, y, radius], index) => {
            const gradient = context.createRadialGradient(width * x, height * y, 0, width * x, height * y, radius * intensity);
            gradient.addColorStop(0, `rgba(245,231,255,${.2 * intensity})`);
            gradient.addColorStop(.72, `rgba(222,207,244,${.11 * intensity})`);
            gradient.addColorStop(1, "rgba(255,255,255,0)");
            context.fillStyle = gradient;
            context.beginPath();
            context.arc(width * x, height * y, radius * intensity, 0, Math.PI * 2);
            context.fill();
        });
    }
    if (effectId === "sparkle" || activeProject?.settings?.sparkleOverlay) {
        const stars = [[.18, .24], [.78, .22], [.84, .68], [.27, .73], [.57, .15]];
        context.save();
        context.fillStyle = `rgba(255,248,255,${.45 * intensity})`;
        context.shadowColor = "#fff4ff";
        context.shadowBlur = 18 * intensity;
        stars.forEach(([x, y], index) => {
            const pulse = .65 + Math.sin(time * 2.4 + index * 1.8) * .35;
            const size = (index % 2 ? 5 : 7) * pulse;
            context.beginPath();
            context.moveTo(width * x, height * y - size);
            context.lineTo(width * x + size * .25, height * y - size * .25);
            context.lineTo(width * x + size, height * y);
            context.lineTo(width * x + size * .25, height * y + size * .25);
            context.lineTo(width * x, height * y + size);
            context.lineTo(width * x - size * .25, height * y + size * .25);
            context.lineTo(width * x - size, height * y);
            context.lineTo(width * x - size * .25, height * y - size * .25);
            context.closePath();
            context.fill();
        });
        context.restore();
    }
    if (effectId === "vhs") {
        context.save();
        context.fillStyle = `rgba(39,30,54,${.08 * intensity})`;
        for (let y = 0; y < height; y += 5) context.fillRect(0, y, width, 1);
        context.restore();
    }
    if (effectId === "film-grain") {
        const dots = Math.floor(180 * intensity);
        context.save();
        context.fillStyle = `rgba(255,255,255,${.2 * intensity})`;
        for (let index = 0; index < dots; index += 1) {
            const x = ((index * 127 + Math.floor(time * 12) * 19) % width);
            const y = ((index * 83 + Math.floor(time * 15) * 7) % height);
            context.fillRect(x, y, 2, 2);
        }
        context.restore();
    }
}

function drawCaption(context, width, height, settings, time) {
    const caption = String(settings.caption || "");
    if (!caption) return;
    const duration = Math.max(.2, Number(settings.captionDuration) || 3);
    const localTime = Math.max(0, Number(time) - (Number(settings.trimStart) || 0));
    let alpha = Math.min(1, localTime / .5);
    if (settings.captionAnimation === "fade") alpha = Math.min(alpha, Math.max(0, (duration - localTime) / .55));
    if (settings.captionAnimation === "typewriter") {
        const chars = Math.ceil(caption.length * Math.min(1, localTime / duration));
        context.__captionText = caption.slice(0, Math.max(1, chars));
    } else {
        context.__captionText = caption;
    }
    const text = context.__captionText;
    const size = Math.max(18, Number(settings.captionSize) || 44);
    const family = settings.captionFont === "sans"
        ? "DM Sans, Arial, sans-serif"
        : settings.captionFont === "script"
            ? "cursive"
            : "Georgia, 'Times New Roman', serif";
    const y = height * Math.min(.95, Math.max(.08, Number(settings.captionY) / 100 || .82));
    context.save();
    context.globalAlpha = Math.max(.08, alpha);
    context.font = `500 ${size}px ${family}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = settings.captionColor || "#ffffff";
    context.shadowColor = settings.captionAnimation === "glow" ? "#eadbff" : "rgba(24,18,34,.72)";
    context.shadowBlur = settings.captionAnimation === "glow" ? 22 : 8;
    let offsetX = 0;
    let offsetY = 0;
    if (settings.captionAnimation === "float") offsetY = Math.sin(time * 2.2) * 9;
    if (settings.captionAnimation === "slide") offsetX = Math.max(-width * .2, (1 - Math.min(1, localTime / .5)) * -width * .25);
    if (settings.captionAnimation === "blur") context.filter = `blur(${Math.max(0, 8 - localTime * 10)}px)`;
    context.fillText(text, width / 2 + offsetX, y + offsetY, width * .85);
    context.restore();
}

function drawFrame() {
    if (!canvasContext) return;
    const width = ui.canvas.width || 1280;
    const height = ui.canvas.height || 720;
    const settings = safeProjectSettings(activeProject?.settings);
    const currentTime = Number(ui.video.currentTime) || 0;
    canvasContext.save();
    canvasContext.filter = "none";
    canvasContext.fillStyle = "#302942";
    canvasContext.fillRect(0, 0, width, height);
    if (ui.video.readyState >= 2 && ui.video.videoWidth) {
        const isBefore = ui.stage.classList.contains("show-before");
        const frameSettings = isBefore
            ? { ...settings, effect: "none", filter: "none", brightness: 100, contrast: 100, saturation: 100 }
            : settings;
        const { filter, effectId, intensity } = canvasFilters(currentTime, frameSettings, Boolean(currentPreviewEffect));
        canvasContext.filter = filter;
        drawFitImage(canvasContext, ui.video, width, height);
        canvasContext.filter = "none";
        drawDecorations(canvasContext, width, height, effectId, intensity, currentTime);

        if (currentOverlayImage && settings.overlays) {
            const imageWidth = width * .56;
            const imageHeight = height * .56;
            const scale = Math.min(imageWidth / currentOverlayImage.width, imageHeight / currentOverlayImage.height);
            const drawWidth = currentOverlayImage.width * scale;
            const drawHeight = currentOverlayImage.height * scale;
            canvasContext.save();
            canvasContext.globalAlpha = Math.min(1, Math.max(0, Number(settings.overlayOpacity) / 100));
            canvasContext.globalCompositeOperation = "screen";
            canvasContext.drawImage(currentOverlayImage, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
            canvasContext.restore();
        }

        const segments = currentSegments();
        const segment = segments.find((item) => currentTime >= item.start && currentTime <= item.end);
        const duration = Math.max(.01, Number(settings.transitionDuration) || .7);
        if (settings.transition !== "none" && segment && duration > 0) {
            const edge = Math.min(currentTime - segment.start, segment.end - currentTime);
            if (edge >= 0 && edge < duration / 2) {
                canvasContext.save();
                canvasContext.globalAlpha = (1 - edge / (duration / 2)) * .2;
                canvasContext.fillStyle = settings.transition === "dissolve" ? "#eee5f2" : "#16121d";
                canvasContext.fillRect(0, 0, width, height);
                canvasContext.restore();
            }
        }
        if (settings.effect === "cinematic-fade" && Number(ui.video.duration)) {
            const fade = Math.max(0, Math.min(1, (currentTime - settings.trimStart) / .6, (settings.trimEnd - currentTime) / .6));
            canvasContext.save();
            canvasContext.globalAlpha = 1 - fade;
            canvasContext.fillStyle = "#17131e";
            canvasContext.fillRect(0, 0, width, height);
            canvasContext.restore();
        }
        drawCaption(canvasContext, width, height, settings, currentTime);
    } else {
        const gradient = canvasContext.createLinearGradient(0, 0, width, height);
        gradient.addColorStop(0, "#554765");
        gradient.addColorStop(.5, "#756783");
        gradient.addColorStop(1, "#b8a6d9");
        canvasContext.fillStyle = gradient;
        canvasContext.fillRect(0, 0, width, height);
        canvasContext.fillStyle = "rgba(255,255,255,.52)";
        for (let index = 0; index < 18; index += 1) {
            const x = (index * 173 + Math.floor(performance.now() / 90) * 3) % width;
            const y = (index * 79 + Math.floor(performance.now() / 140) * 2) % height;
            canvasContext.beginPath();
            canvasContext.arc(x, y, index % 3 + 1, 0, Math.PI * 2);
            canvasContext.fill();
        }
    }
    canvasContext.restore();
}

function startCanvasLoop() {
    const loop = () => {
        drawFrame();
        renderFrameRequest = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(renderFrameRequest);
    renderFrameRequest = requestAnimationFrame(loop);
}

function previewEffect(effectId) {
    currentPreviewEffect = effectId;
    clearTimeout(previewTimer);
    drawFrame();
    previewTimer = window.setTimeout(() => {
        currentPreviewEffect = "";
        drawFrame();
    }, 1700);
    toast(`Previewing ${EFFECTS.find((effect) => effect.id === effectId)?.name || effectId}.`);
}

function seekTo(value) {
    if (!ui.video.src || !Number.isFinite(Number(value))) return;
    const duration = Number(ui.video.duration) || Number(activeProject?.duration) || 0;
    ui.video.currentTime = Math.max(0, Math.min(Number(value), duration));
}

async function togglePlayback() {
    if (!ui.video.src) {
        $("#video-file-input").click();
        return;
    }
    if (ui.video.paused) {
        try {
            await ensureAudioGraph();
            if (ui.music.src) {
                if (ui.music.currentTime === 0 && ui.video.currentTime > 0) ui.music.currentTime = ui.video.currentTime;
                await ui.music.play().catch(() => undefined);
            }
            const segments = currentSegments();
            const allowed = segments.find((segment) => ui.video.currentTime >= segment.start && ui.video.currentTime < segment.end);
            if (!allowed) {
                const next = segments.find((segment) => segment.start >= ui.video.currentTime) || segments[0];
                if (next) seekTo(next.start);
            }
            await ui.video.play();
            $("#play-button").textContent = "Ⅱ";
            $("#play-button").setAttribute("aria-label", "Pause video");
        } catch (error) {
            console.error("Could not play video:", error);
            toast("The video could not start playing in this browser.");
        }
    } else {
        ui.video.pause();
        ui.music.pause();
        $("#play-button").textContent = "▶";
        $("#play-button").setAttribute("aria-label", "Play video");
    }
}

function updatePlaybackUi() {
    const time = Number(ui.video.currentTime) || 0;
    const duration = Number(ui.video.duration) || Number(activeProject?.duration) || 0;
    $("#current-time").textContent = formatTime(time);
    $("#duration-time").textContent = formatTime(duration);
    const percent = duration ? (time / duration) * 100 : 0;
    $("#seek-slider").value = String(time);
    $("#timeline-scrub").value = String(time);
    $("#playhead").style.left = `${percent}%`;
    updateFadeLevels();
    if (!exporting && !ui.video.paused) {
        const segments = currentSegments();
        const index = segments.findIndex((segment) => time >= segment.start && time < segment.end);
        if (index >= 0 && time >= segments[index].end - .03) {
            if (segments[index + 1]) {
                seekTo(segments[index + 1].start);
            } else {
                ui.video.pause();
                ui.music.pause();
            }
        }
    }
}

function splitAtPlayhead() {
    if (!activeProject || !ui.video.src) {
        toast("Import a video before splitting a clip.");
        return;
    }
    const time = Number(ui.video.currentTime) || 0;
    const segments = currentSegments();
    const index = segments.findIndex((segment) => time > segment.start + .08 && time < segment.end - .08);
    if (index < 0) {
        toast("Move the playhead inside a clip to split it.");
        return;
    }
    pushUndo();
    const original = segments[index];
    segments.splice(index, 1, { start: original.start, end: time }, { start: time, end: original.end });
    activeProject.settings.segments = segments;
    selectedSegment = index + 1;
    activeProject.settings.selectedSegment = selectedSegment;
    recordHistory(`Split clip at ${formatTime(time)}`);
    scheduleAutosave();
    renderTimeline();
    renderToolPanel();
    toast("Clip split at the playhead.");
}

function removeSelectedSegment() {
    const segments = currentSegments();
    if (segments.length < 2 || !segments[selectedSegment]) {
        toast("Split a clip first to remove just one section.");
        return;
    }
    pushUndo();
    const [removed] = segments.splice(selectedSegment, 1);
    activeProject.settings.segments = segments;
    selectedSegment = Math.max(0, Math.min(selectedSegment, segments.length - 1));
    activeProject.settings.selectedSegment = selectedSegment;
    recordHistory(`Removed clip ${formatTime(removed.start)}–${formatTime(removed.end)}`);
    scheduleAutosave();
    renderTimeline();
    renderToolPanel();
    toast("That clip will be left out of the export.");
}

function moveSegment(index, targetStart) {
    const segments = currentSegments();
    const segment = segments[index];
    if (!segment) return;
    const duration = Number(ui.video.duration) || Number(activeProject.duration) || 0;
    const length = segment.end - segment.start;
    const min = index > 0 ? segments[index - 1].end : Number(activeProject.settings.trimStart) || 0;
    const max = index < segments.length - 1 ? segments[index + 1].start - length : (Number(activeProject.settings.trimEnd) || duration) - length;
    const nextStart = Math.max(min, Math.min(Number(targetStart), max));
    pushUndo();
    segments[index] = { start: nextStart, end: nextStart + length };
    activeProject.settings.segments = segments;
    selectedSegment = index;
    seekTo(nextStart);
    recordHistory("Moved a timeline clip");
    scheduleAutosave();
    renderTimeline();
    renderToolPanel();
}

function handleTrimDrag(event) {
    const handle = event.target.closest("[data-trim-handle]");
    if (!handle || !activeProject) return;
    event.preventDefault();
    const lane = $("#video-clip-lane");
    const bounds = lane.getBoundingClientRect();
    const duration = Number(ui.video.duration) || Number(activeProject.duration) || 0;
    const before = clone(activeProject.settings);
    const move = (pointerEvent) => {
        const ratio = Math.max(0, Math.min(1, (pointerEvent.clientX - bounds.left) / bounds.width));
        const time = ratio * duration;
        if (handle.dataset.trimHandle === "start") activeProject.settings.trimStart = Math.min(time, activeProject.settings.trimEnd - .1);
        else activeProject.settings.trimEnd = Math.max(time, activeProject.settings.trimStart + .1);
        const segments = currentSegments();
        if (segments.length <= 1) activeProject.settings.segments = [{ start: activeProject.settings.trimStart, end: activeProject.settings.trimEnd }];
        else {
            segments[0].start = activeProject.settings.trimStart;
            segments[segments.length - 1].end = activeProject.settings.trimEnd;
            activeProject.settings.segments = segments;
        }
        renderTimeline();
        drawFrame();
    };
    const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        undoStack.push(before);
        redoStack = [];
        recordHistory("Adjusted a trim handle");
        scheduleAutosave();
        renderToolPanel();
        updateUndoButtons();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
}

function populateExportFormats() {
    const select = $("#export-format");
    const candidates = [
        { mime: "video/webm;codecs=vp9,opus", label: "WebM · VP9" },
        { mime: "video/webm;codecs=vp8,opus", label: "WebM · VP8" },
        { mime: "video/webm", label: "WebM" },
        { mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", label: "MP4 · H.264" },
        { mime: "video/mp4", label: "MP4" },
    ];
    const supported = candidates.filter((item, index) =>
        window.MediaRecorder && MediaRecorder.isTypeSupported(item.mime)
        && candidates.findIndex((other) => other.label.split(" · ")[0] === item.label.split(" · ")[0]) === index);
    select.innerHTML = supported.length
        ? supported.map((item) => `<option value="${escapeHtml(item.mime)}">${escapeHtml(item.label)}</option>`).join("")
        : '<option value="">No supported recording format</option>';
    if (supported.length) select.value = supported[0].mime;
    $("#export-support-note").textContent = supported.length
        ? `Supported here: ${supported.map((item) => item.label.split(" · ")[0]).filter((value, index, list) => list.indexOf(value) === index).join(", ")}. Export is rendered locally; keep this tab open.`
        : "This browser does not support MediaRecorder video export. Try a current version of Chrome, Edge, or Firefox.";
    $("#start-export").disabled = !supported.length;
}

function updateExportProgress(percent, label = "Rendering your film…") {
    const value = Math.max(0, Math.min(100, percent));
    $("#export-progress-fill").style.width = `${value}%`;
    $("#export-progress-percent").textContent = `${Math.round(value)}%`;
    $("#export-progress-label").textContent = label;
}

function seeked() {
    return new Promise((resolve) => {
        if (Math.abs(ui.video.currentTime - Number(ui.video.dataset.seekTarget || ui.video.currentTime)) < .04) {
            resolve();
            return;
        }
        ui.video.addEventListener("seeked", resolve, { once: true });
        window.setTimeout(resolve, 3000);
    });
}

async function seekAndWait(time) {
    ui.video.dataset.seekTarget = String(time);
    ui.video.currentTime = time;
    await new Promise((resolve) => {
        const finish = () => {
            ui.video.removeEventListener("seeked", finish);
            resolve();
        };
        ui.video.addEventListener("seeked", finish, { once: true });
        if (Math.abs(ui.video.currentTime - time) < .02) finish();
        window.setTimeout(finish, 4000);
    });
}

function waitForSegmentEnd(start, end, progressCallback, elapsedBefore, totalDuration) {
    return new Promise((resolve, reject) => {
        let animationFrame = 0;
        let settled = false;
        const check = () => {
            if (settled) return;
            if (!exporting) {
                settled = true;
                cancelAnimationFrame(animationFrame);
                reject(new Error("Export was cancelled."));
                return;
            }
            const segmentProgress = Math.max(0, Math.min(end - start, ui.video.currentTime - start));
            const progress = ((elapsedBefore + segmentProgress) / totalDuration) * 100;
            progressCallback(Math.max(0, Math.min(99, progress)));
            if (ui.video.currentTime >= end - .015 || ui.video.ended) {
                settled = true;
                cancelAnimationFrame(animationFrame);
                resolve();
                return;
            }
            animationFrame = requestAnimationFrame(check);
        };
        animationFrame = requestAnimationFrame(check);
    });
}

function getExportSegments() {
    const segments = currentSegments();
    if (!segments.length) throw new Error("Add a video segment before exporting.");
    const settings = activeProject.settings;
    const trimStart = Number(settings.trimStart) || 0;
    const trimEnd = Number(settings.trimEnd) || Number(ui.video.duration);
    const clipped = segments.map((segment) => ({
        start: Math.max(trimStart, segment.start),
        end: Math.min(trimEnd, segment.end),
    })).filter((segment) => segment.end > segment.start);
    if (!clipped.length) throw new Error("Your trim range has no video to export.");
    return clipped;
}

function setExportResolution(value) {
    const height = Number(value) || 1080;
    const width = Math.round(height * 16 / 9);
    ui.canvas.width = width;
    ui.canvas.height = height;
    $("#preview-resolution").textContent = height === 2160 ? "4K" : `${height}p`;
    drawFrame();
}

async function runExport(event) {
    event.preventDefault();
    if (!activeProject || !ui.video.src || ui.video.readyState < 2) {
        toast("Import and load a video before exporting.");
        return;
    }
    if (!window.MediaRecorder || !ui.canvas.captureStream) {
        toast("This browser cannot render video exports. Try a current Chrome, Edge, or Firefox.");
        return;
    }
    let segments;
    try {
        segments = getExportSegments();
        await ensureAudioGraph();
    } catch (error) {
        toast(error.message || "Export could not be prepared.");
        return;
    }

    const mimeType = $("#export-format").value;
    if (!mimeType || !MediaRecorder.isTypeSupported(mimeType)) {
        toast("That export format is not supported by this browser.");
        return;
    }
    exporting = true;
    $("#export-progress-wrap").hidden = false;
    $("#start-export").disabled = true;
    $("#cancel-export").textContent = "Cancel export";
    $("#export-modal-title").textContent = "Rendering your film";
    updateExportProgress(0, "Preparing your canvas…");
    const previousWidth = ui.canvas.width;
    const previousHeight = ui.canvas.height;
    const previousTime = ui.video.currentTime;
    const previousPaused = ui.video.paused;
    const height = Number($("#export-resolution").value) || 1080;
    setExportResolution(height);

    let stream;
    let recorder;
    let stoppedPromise;
    const chunks = [];
    try {
        await audioContext.resume();
        stream = ui.canvas.captureStream(30);
        exportAudioDestination.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
        recorder = new MediaRecorder(stream, { mimeType });
        activeRecorder = recorder;
        stoppedPromise = new Promise((resolve, reject) => {
            recorder.onstop = resolve;
            recorder.onerror = (error) => reject(error.error || new Error("MediaRecorder failed while exporting."));
        });
        recorder.ondataavailable = (eventData) => {
            if (eventData.data && eventData.data.size) chunks.push(eventData.data);
        };
        recorder.start(500);
        const totalDuration = segments.reduce((sum, segment) => sum + (segment.end - segment.start), 0);
        let accumulated = 0;
        for (const segment of segments) {
            if (!exporting) throw new Error("Export was cancelled.");
            await seekAndWait(segment.start);
            if (recorder.state === "paused") recorder.resume();
            applyPlaybackSpeed();
            await ui.video.play();
            if (ui.music.src) {
                ui.music.currentTime = Math.max(0, accumulated);
                await ui.music.play().catch((error) => console.warn("Background music did not start:", error));
            }
            await waitForSegmentEnd(segment.start, segment.end, updateExportProgress, accumulated, totalDuration);
            const segmentLength = segment.end - segment.start;
            accumulated += segmentLength;
            ui.video.pause();
            ui.music.pause();
            if (recorder.state === "recording") recorder.pause();
        }
        if (recorder.state !== "inactive") recorder.stop();
        await stoppedPromise;
        if (!chunks.length) throw new Error("The browser produced an empty video file.");
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType });
        if (blob.size < 1024) throw new Error("The rendered video is too small to be valid.");
        await saveExport(blob, mimeType);
        updateExportProgress(100, "Your film is ready.");
        toast("Export complete. Your video is saved in My Videos.");
        window.setTimeout(() => {
            if ($("#export-modal").open) $("#export-modal").close();
        }, 900);
    } catch (error) {
        console.error("Video export failed:", error);
        if (recorder && recorder.state !== "inactive") {
            try { recorder.stop(); } catch (stopError) { console.error("Could not stop failed recorder:", stopError); }
        }
        toast(error.message || "The video could not be exported.");
        updateExportProgress(0, "Export stopped. Check the browser format or try a smaller resolution.");
    } finally {
        exporting = false;
        activeRecorder = null;
        ui.video.pause();
        ui.music.pause();
        ui.canvas.width = previousWidth || 1280;
        ui.canvas.height = previousHeight || 720;
        if (Number.isFinite(previousTime)) seekTo(previousTime);
        if (!previousPaused && ui.video.src) ui.video.play().catch(() => undefined);
        drawFrame();
        $("#start-export").disabled = false;
        $("#cancel-export").textContent = "Close";
        scheduleAutosave();
    }
}

async function saveExport(blob, mimeType) {
    const id = makeId();
    const extension = mimeType.includes("mp4") ? "mp4" : "webm";
    const fileName = `${slugify(activeProject.name)}-${new Date().toISOString().slice(0, 10)}.${extension}`;
    const key = `export:${id}`;
    await storeBlob(key, blob, fileName);
    exportedVideos.unshift({
        id,
        key,
        name: activeProject.name,
        fileName,
        format: extension.toUpperCase(),
        createdAt: new Date().toISOString(),
        size: blob.size,
    });
    exportedVideos = exportedVideos.slice(0, 20);
    saveJson(STORAGE.exports, exportedVideos);
    const url = URL.createObjectURL(blob);
    currentExports.push(url);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    recordHistory(`Exported ${fileName}`);
}

function slugify(value) {
    return String(value).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "dreamscape-film";
}

function openExportDialog() {
    if (!activeProject || !ui.video.src) {
        toast("Import a video before opening export.");
        return;
    }
    populateExportFormats();
    $("#export-progress-wrap").hidden = true;
    $("#start-export").disabled = false;
    $("#cancel-export").textContent = "Cancel";
    $("#export-modal-title").textContent = "Export your film";
    $("#export-modal").showModal();
}

function cancelExport() {
    if (exporting) {
        exporting = false;
        if (activeRecorder && activeRecorder.state !== "inactive") activeRecorder.stop();
        ui.video.pause();
        ui.music.pause();
        updateExportProgress(0, "Export cancelled.");
        return;
    }
    if ($("#export-modal").open) $("#export-modal").close();
}

function applyTemplate(templateId) {
    const template = TEMPLATES.find((item) => item.id === templateId);
    if (!template) return;
    const preset = {
        effect: template.effect,
        filter: template.filter,
        transition: template.transition,
        ...MOOD_PRESETS[template.mood],
    };
    const project = createProject(template.name, { ...DEFAULT_SETTINGS, ...preset });
    project.tone = template.tone;
    saveProject(false);
    toast(`${template.name} mood applied. Add a video to make it yours.`);
}

function applyMood(mood) {
    const preset = MOOD_PRESETS[mood];
    if (!preset) {
        toast("Choose a mood to get a local editing suggestion.");
        return;
    }
    applySettings(preset, `${mood[0].toUpperCase()}${mood.slice(1)} mood suggestion`);
    toast(`A ${mood} look is ready. Tweak anything you like.`);
}

function toggleFavoriteEffect(effectId) {
    favoriteEffects = favoriteEffects.includes(effectId)
        ? favoriteEffects.filter((item) => item !== effectId)
        : [...favoriteEffects, effectId];
    saveJson(STORAGE.favorites, favoriteEffects);
    renderToolPanel();
    if (currentView === "favorites") renderLibrary("favorites");
    toast(favoriteEffects.includes(effectId) ? "Effect saved to favourites." : "Effect removed from favourites.");
}

function markBeat() {
    if (!activeProject) return;
    pushUndo();
    const markers = Array.isArray(activeProject.settings.beatMarkers) ? activeProject.settings.beatMarkers : [];
    markers.push(Number(ui.video.currentTime) || 0);
    activeProject.settings.beatMarkers = [...new Set(markers)].sort((a, b) => a - b);
    recordHistory(`Marked beat at ${formatTime(ui.video.currentTime)}`);
    scheduleAutosave();
    renderToolPanel();
    toast(`Beat marker added at ${formatTime(ui.video.currentTime)}.`);
}

function removeMusic() {
    if (!activeProject) return;
    ui.music.pause();
    if (currentMusicUrl) URL.revokeObjectURL(currentMusicUrl);
    currentMusicUrl = "";
    currentMusicBlob = null;
    ui.music.removeAttribute("src");
    ui.music.load();
    activeProject.media.audioKey = "";
    activeProject.media.audioName = "";
    saveProject(false);
    renderTimeline();
    renderToolPanel();
    recordHistory("Removed soundtrack");
    toast("Soundtrack removed.");
}

function removeImage() {
    if (!activeProject) return;
    if (currentOverlayUrl) URL.revokeObjectURL(currentOverlayUrl);
    currentOverlayUrl = "";
    currentOverlayBlob = null;
    currentOverlayImage = null;
    activeProject.media.imageKey = "";
    activeProject.media.imageName = "";
    activeProject.settings.overlays = false;
    saveProject(false);
    renderToolPanel();
    drawFrame();
    recordHistory("Removed image overlay");
    toast("Overlay removed.");
}

function setOutputCanvas() {
    const height = Number($("#export-resolution").value) || 1080;
    setExportResolution(height);
}

function handleToolAction(event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "apply-effect") applySettings({ effect: button.dataset.effect }, `Applied ${EFFECTS.find((effect) => effect.id === button.dataset.effect)?.name || "effect"}`);
    else if (action === "preview-effect") previewEffect(button.dataset.effect);
    else if (action === "favorite-effect") toggleFavoriteEffect(button.dataset.effect);
    else if (action === "apply-filter") applySettings({ filter: button.dataset.filter }, `Applied ${FILTERS.find((filter) => filter.id === button.dataset.filter)?.name || "filter"}`);
    else if (action === "suggest-mood") applyMood($("#mood-select").value);
    else if (action === "mark-in") {
        const start = Number(ui.video.currentTime) || 0;
        applySettings({ trimStart: start, segments: [{ start, end: Number(activeProject.settings.trimEnd) || Number(ui.video.duration) }] }, "Set trim in point");
    } else if (action === "mark-out") {
        const end = Number(ui.video.currentTime) || 0;
        applySettings({ trimEnd: end, segments: [{ start: Number(activeProject.settings.trimStart) || 0, end }] }, "Set trim out point");
    } else if (action === "split") splitAtPlayhead();
    else if (action === "delete-segment") removeSelectedSegment();
    else if (action === "select-segment") {
        selectedSegment = Number(button.dataset.segment) || 0;
        activeProject.settings.selectedSegment = selectedSegment;
        const segment = currentSegments()[selectedSegment];
        if (segment) seekTo(segment.start);
        renderTimeline();
        renderToolPanel();
    } else if (action === "choose-audio") $("#audio-file-input").click();
    else if (action === "preview-audio") {
        ensureAudioGraph().then(() => ui.music.paused ? ui.music.play() : ui.music.pause()).catch((error) => toast(error.message));
    } else if (action === "remove-audio") removeMusic();
    else if (action === "choose-image") $("#image-file-input").click();
    else if (action === "remove-image") removeImage();
    else if (action === "mark-beat") markBeat();
    else if (action === "reset-color") applySettings({ brightness: 100, contrast: 100, saturation: 100 }, "Reset colour adjustments");
    else if (action === "set-speed") applySettings({ speed: Number(button.dataset.speed) }, "Changed playback speed");
}

function handleLibraryClick(event) {
    const templateButton = event.target.closest("[data-template]");
    if (templateButton) {
        applyTemplate(templateButton.dataset.template);
        return;
    }
    const menuButton = event.target.closest("[data-project-menu]");
    if (menuButton) {
        event.stopPropagation();
        const project = projectById(menuButton.dataset.projectMenu);
        if (project && window.confirm(`Delete the project “${project.name}” and its saved media?`)) deleteProject(project.id);
        return;
    }
    const projectCardElement = event.target.closest("[data-open-project]");
    if (projectCardElement) openSavedProject(projectCardElement.dataset.openProject);
}

async function deleteProject(projectId) {
    const project = projectById(projectId);
    if (!project) return;
    try {
        const database = await dbOpen();
        await new Promise((resolve, reject) => {
            const transaction = database.transaction("media", "readwrite");
            [project.media?.videoKey, project.media?.audioKey, project.media?.imageKey].filter(Boolean).forEach((key) => transaction.objectStore("media").delete(key));
            transaction.oncomplete = resolve;
            transaction.onerror = () => reject(transaction.error || new Error("Could not remove project media."));
        });
    } catch (error) {
        console.error("Could not clean up removed project media:", error);
        toast("The project was removed, but some stored media could not be cleared.");
    }
    projects = projects.filter((item) => item.id !== projectId);
    saveJson(STORAGE.projects, projects);
    if (activeProject?.id === projectId) {
        releaseMediaUrls();
        activeProject = null;
        switchView("dashboard");
    }
    renderProjects();
    renderProjectCount();
    if (currentView !== "dashboard") renderLibrary(currentView);
    toast("Project deleted.");
}

function handleProjectRename() {
    if (!activeProject) return;
    const name = window.prompt("Give your project a new name:", activeProject.name);
    if (!name || !name.trim()) return;
    activeProject.name = name.trim().slice(0, 60);
    $("#editor-project-name").textContent = activeProject.name;
    $("#preview-project-label").textContent = activeProject.name.toUpperCase();
    recordHistory("Renamed project");
    saveProject(false);
}

function setupEvents() {
    $$("[data-create-project]").forEach((button) => button.addEventListener("click", openProjectDialog));
    $("#project-form").addEventListener("submit", (event) => {
        event.preventDefault();
        const name = $("#project-name-input").value.trim();
        if (!name) return;
        $("#project-modal").close();
        createProject(name);
    });
    $$("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => {
        const dialog = $(`#${button.dataset.closeDialog}`);
        if (dialog?.open) dialog.close();
    }));

    document.addEventListener("click", (event) => {
        const nav = event.target.closest("[data-view]");
        if (nav && nav.dataset.view) {
            switchView(nav.dataset.view);
            return;
        }
        const card = event.target.closest("[data-open-project], [data-project-menu], [data-template]");
        if (card) handleLibraryClick({ target: card, stopPropagation: () => event.stopPropagation() });
    });
    document.addEventListener("keydown", (event) => {
        const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
        if (event.key === "Escape") closeSidebar();
        if (typing || $("#project-modal").open || $("#export-modal").open) return;
        if (event.key === " " && currentView === "editor") {
            event.preventDefault();
            togglePlayback();
        } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
            event.preventDefault();
            event.shiftKey ? redo() : undo();
        } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "e") {
            event.preventDefault();
            openExportDialog();
        } else if (event.key.toLowerCase() === "n") openProjectDialog();
    });

    $("#quick-import").addEventListener("click", () => $("#video-file-input").click());
    $("#empty-import").addEventListener("click", () => $("#video-file-input").click());
    $("#add-media").addEventListener("click", () => $("#video-file-input").click());
    $("#video-file-input").addEventListener("change", (event) => {
        setProjectVideo(event.target.files[0]);
        event.target.value = "";
    });
    $("#audio-file-input").addEventListener("change", (event) => {
        setMusicFile(event.target.files[0]);
        event.target.value = "";
    });
    $("#image-file-input").addEventListener("change", (event) => {
        const file = event.target.files[0];
        if (file && file.type.startsWith("image/")) attachOverlay(file, file.name, true);
        else if (file) toast("Choose an image file for your overlay.");
        event.target.value = "";
    });

    $("#play-button").addEventListener("click", togglePlayback);
    $("#mute-button").addEventListener("click", () => {
        if (!activeProject) return;
        applySettings({ muted: !activeProject.settings.muted }, activeProject.settings.muted ? "Unmuted preview" : "Muted preview");
    });
    $("#video-volume").addEventListener("input", (event) => {
        if (!activeProject) return;
        activeProject.settings.videoVolume = Number(event.target.value);
        activeProject.settings.muted = Number(event.target.value) === 0;
        updateGains();
    });
    $("#video-volume").addEventListener("change", () => {
        if (!activeProject) return;
        recordHistory("Adjusted video volume");
        scheduleAutosave();
        syncSettingsToEditor();
    });

    const seekHandler = (event) => seekTo(event.target.value);
    $("#seek-slider").addEventListener("input", seekHandler);
    $("#timeline-scrub").addEventListener("input", seekHandler);
    $("#timeline-scrub").addEventListener("change", renderTimeline);
    ui.video.addEventListener("timeupdate", updatePlaybackUi);
    ui.video.addEventListener("durationchange", () => {
        if (activeProject) {
            activeProject.duration = Number(ui.video.duration) || 0;
            $("#duration-time").textContent = formatTime(ui.video.duration);
            renderTimeline();
            renderToolPanel();
        }
    });
    ui.video.addEventListener("play", () => {
        $("#play-button").textContent = "Ⅱ";
        $("#play-button").setAttribute("aria-label", "Pause video");
    });
    ui.video.addEventListener("pause", () => {
        $("#play-button").textContent = "▶";
        $("#play-button").setAttribute("aria-label", "Play video");
        ui.music.pause();
    });
    ui.video.addEventListener("ended", () => {
        $("#play-button").textContent = "▶";
        $("#play-button").setAttribute("aria-label", "Play video");
    });

    $("#fullscreen-preview").addEventListener("click", () => {
        if (ui.stage.requestFullscreen) ui.stage.requestFullscreen();
        else toast("Fullscreen preview is not supported in this browser.");
    });
    $("#player-fullscreen").addEventListener("click", () => $("#fullscreen-preview").click());
    $("#before-after").addEventListener("click", (event) => {
        event.currentTarget.classList.toggle("active");
        event.currentTarget.textContent = event.currentTarget.classList.contains("active") ? "After" : "Before / after";
        ui.stage.classList.toggle("show-before", event.currentTarget.classList.contains("active"));
        drawFrame();
    });

    $$(".tool-button").forEach((button) => button.addEventListener("click", () => switchTool(button.dataset.tool)));
    ui.toolPanel.addEventListener("click", handleToolAction);
    ui.toolPanel.addEventListener("input", (event) => {
        if (event.target.dataset.setting) updateSettingFromElement(event.target);
    });
    ui.toolPanel.addEventListener("change", (event) => {
        if (event.target.dataset.setting) {
            if (!pendingUndoSnapshot) pendingUndoSnapshot = clone(activeProject.settings);
            finishSettingEdit();
            renderToolPanel();
            if (event.target.dataset.setting.startsWith("trim")) renderTimeline();
        }
    });
    $("#split-clip").addEventListener("click", splitAtPlayhead);
    $("#timeline-scroll").addEventListener("pointerdown", handleTrimDrag);
    $("#timeline-scroll").addEventListener("click", (event) => {
        const segmentButton = event.target.closest("[data-segment]");
        if (!segmentButton || segmentButton.classList.contains("trim-handle")) return;
        selectedSegment = Number(segmentButton.dataset.segment) || 0;
        if (activeProject) activeProject.settings.selectedSegment = selectedSegment;
        const segment = currentSegments()[selectedSegment];
        if (segment) seekTo(segment.start);
        renderTimeline();
        renderToolPanel();
    });
    $("#timeline-scroll").addEventListener("dragstart", (event) => {
        const segment = event.target.closest(".video-segment");
        if (!segment) return;
        event.dataTransfer.setData("text/dreamscape-segment", segment.dataset.segment);
        event.dataTransfer.effectAllowed = "move";
    });
    $("#timeline-scroll").addEventListener("dragover", (event) => {
        if (event.target.closest('[data-track="video"]')) event.preventDefault();
    });
    $("#timeline-scroll").addEventListener("drop", (event) => {
        const lane = event.target.closest('[data-track="video"]');
        const index = Number(event.dataTransfer.getData("text/dreamscape-segment"));
        if (!lane || !Number.isInteger(index)) return;
        event.preventDefault();
        const rect = lane.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
        const duration = Number(ui.video.duration) || 0;
        moveSegment(index, ratio * duration);
    });
    $("#zoom-in").addEventListener("click", () => {
        timelineZoom = Math.min(200, timelineZoom + 25);
        renderTimeline();
    });
    $("#zoom-out").addEventListener("click", () => {
        timelineZoom = Math.max(50, timelineZoom - 25);
        renderTimeline();
    });
    $("#playhead").addEventListener("pointerdown", (event) => {
        event.preventDefault();
        const lane = $('[data-track="video"]');
        const rect = lane.getBoundingClientRect();
        const move = (pointer) => {
            const ratio = Math.max(0, Math.min(1, (pointer.clientX - rect.left) / rect.width));
            seekTo(ratio * (Number(ui.video.duration) || 0));
        };
        move(event);
        const up = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up, { once: true });
    });

    $("#undo-button").addEventListener("click", undo);
    $("#redo-button").addEventListener("click", redo);
    $("#save-project").addEventListener("click", () => saveProject(true));
    $("#rename-project").addEventListener("click", handleProjectRename);
    $("#open-export").addEventListener("click", openExportDialog);
    $("#export-form").addEventListener("submit", runExport);
    $("#cancel-export").addEventListener("click", cancelExport);
    $("#export-resolution").addEventListener("change", setOutputCanvas);
    $("#inspector-close").addEventListener("click", () => switchTool("trim"));

    $("#theme-toggle").addEventListener("click", () => setTheme());
    $("#top-theme-toggle").addEventListener("click", () => setTheme());
    $("#mobile-menu").addEventListener("click", () => {
        ui.sidebar.classList.add("is-open");
        $("#sidebar-scrim").classList.add("is-visible");
    });
    $("#sidebar-scrim").addEventListener("click", closeSidebar);
}

function closeSidebar() {
    ui.sidebar.classList.remove("is-open");
    $("#sidebar-scrim").classList.remove("is-visible");
}

function setStarterCanvasSize() {
    ui.canvas.width = 1280;
    ui.canvas.height = 720;
}

async function init() {
    document.documentElement.dataset.theme = theme;
    setTheme(theme);
    setStarterCanvasSize();
    renderProjects();
    renderTemplates();
    renderProjectCount();
    populateExportFormats();
    setupEvents();
    startCanvasLoop();
    if (activeProject) renderEditorView();
}

init();
