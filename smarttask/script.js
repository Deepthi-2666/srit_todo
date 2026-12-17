"use strict";

const STORAGE = {
    tasks: "taskbloom.tasks.v1",
    legacyTasks: "smarttask.tasks.v1",
    settings: "taskbloom.settings.v1",
    achievements: "taskbloom.achievements.v1",
    timer: "taskbloom.timer.v1",
};

const CATEGORIES = [
    { name: "Study", icon: "📚" },
    { name: "Personal", icon: "🌿" },
    { name: "Work", icon: "💻" },
    { name: "Goals", icon: "🎯" },
    { name: "Shopping", icon: "🛍️" },
];
const PRIORITIES = ["urgent", "high", "medium", "low"];
const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 };
const ACHIEVEMENT_MILESTONES = [
    { id: "first-bloom", title: "First bloom", detail: "Complete your first task", target: 1 },
    { id: "steady-steps", title: "Steady steps", detail: "Complete 5 tasks", target: 5 },
    { id: "growing-strong", title: "Growing strong", detail: "Complete 10 tasks", target: 10 },
    { id: "garden-in-bloom", title: "Garden in bloom", detail: "Complete 25 tasks", target: 25 },
];
const QUOTES = [
    ["Great things are done by a series of small things brought together.", "Vincent van Gogh"],
    ["The secret of getting ahead is getting started.", "Mark Twain"],
    ["It always seems impossible until it’s done.", "Nelson Mandela"],
    ["You don’t have to see the whole staircase, just take the first step.", "Martin Luther King Jr."],
    ["Action is the foundational key to all success.", "Pablo Picasso"],
    ["Start where you are. Use what you have. Do what you can.", "Arthur Ashe"],
    ["Small steps. Beautiful progress.", "A thought for today"],
];
const FOCUS_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;

const el = {
    sidebar: document.querySelector("#sidebar"),
    sidebarScrim: document.querySelector("#sidebar-scrim"),
    categoryNav: document.querySelector("#category-nav"),
    taskList: document.querySelector("#task-list"),
    search: document.querySelector("#search-input"),
    sort: document.querySelector("#sort-select"),
    taskDialog: document.querySelector("#task-dialog"),
    taskForm: document.querySelector("#task-form"),
    taskTitle: document.querySelector("#task-title"),
    taskDescription: document.querySelector("#task-description"),
    taskPriority: document.querySelector("#task-priority"),
    taskCategory: document.querySelector("#task-category"),
    taskDueDate: document.querySelector("#task-due-date"),
    taskDueTime: document.querySelector("#task-due-time"),
    taskTags: document.querySelector("#task-tags"),
    taskDialogTitle: document.querySelector("#dialog-title"),
    saveTaskButton: document.querySelector("#save-task-button"),
    settingsDialog: document.querySelector("#settings-dialog"),
    settingsForm: document.querySelector("#settings-form"),
    toastRegion: document.querySelector("#toast-region"),
};

let tasks = loadTasks();
let settings = loadSettings();
let achievements = loadAchievements();
let activeView = "dashboard";
let activeFilter = "all";
let activeCategory = null;
let selectedCalendarDate = null;
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let editingTaskId = null;
let searchDebounce = 0;
let timerInterval = null;
let focusTimer = loadFocusTimer();

function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
        return window.crypto.randomUUID();
    }
    return `task-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

function localDateString(date = new Date()) {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
    ].join("-");
}

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    })[character]);
}

function normalizeTask(value, usedIds = new Set()) {
    if (!value || typeof value !== "object" || typeof value.title !== "string") {
        return null;
    }
    const title = value.title.trim();
    if (!title) return null;

    let id = typeof value.id === "string" && value.id.trim() ? value.id.trim() : createId();
    while (usedIds.has(id)) id = createId();
    usedIds.add(id);

    let category = CATEGORIES.some((item) => item.name === value.category) ? value.category : "Personal";
    if (value.category === "Other") category = "Goals";
    const oldPriority = value.priority === "urgent" ? "urgent" : value.priority;
    const priority = PRIORITIES.includes(oldPriority) ? oldPriority : "medium";
    const dueDate = typeof value.dueDate === "string" && isValidDate(value.dueDate) ? value.dueDate : "";
    const dueTime = typeof value.dueTime === "string" && /^\d{2}:\d{2}$/.test(value.dueTime) ? value.dueTime : "";
    const tags = Array.isArray(value.tags)
        ? [...new Set(value.tags.filter((tag) => typeof tag === "string").map((tag) => tag.trim()).filter(Boolean))].slice(0, 10)
        : [];
    const now = new Date().toISOString();

    return {
        id,
        title: title.slice(0, 120),
        description: typeof value.description === "string" ? value.description.slice(0, 500) : "",
        priority,
        category,
        dueDate,
        dueTime,
        tags,
        completed: Boolean(value.completed),
        completedAt: typeof value.completedAt === "string" ? value.completedAt : "",
        pinned: Boolean(value.pinned),
        favorite: Boolean(value.favorite),
        createdAt: typeof value.createdAt === "string" ? value.createdAt : now,
        updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : now,
    };
}

function isValidDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function loadTasks() {
    try {
        let saved = localStorage.getItem(STORAGE.tasks);
        if (saved === null) {
            saved = localStorage.getItem(STORAGE.legacyTasks);
            if (saved !== null) localStorage.setItem(STORAGE.tasks, saved);
        }
        const parsed = JSON.parse(saved || "[]");
        if (!Array.isArray(parsed)) return [];
        const usedIds = new Set();
        return parsed.map((task) => normalizeTask(task, usedIds)).filter(Boolean);
    } catch (error) {
        console.error("Could not load saved TaskBloom tasks:", error);
        return [];
    }
}

function loadSettings() {
    const defaults = { displayName: "Alex Morgan", avatar: "A", dailyGoal: 5, theme: "light", focusTaskId: "" };
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE.settings) || "{}");
        return {
            ...defaults,
            ...saved,
            displayName: typeof saved.displayName === "string" && saved.displayName.trim() ? saved.displayName.trim().slice(0, 40) : defaults.displayName,
            avatar: typeof saved.avatar === "string" ? saved.avatar.slice(0, 4) : defaults.avatar,
            dailyGoal: Number.isInteger(Number(saved.dailyGoal)) ? Math.min(50, Math.max(1, Number(saved.dailyGoal))) : defaults.dailyGoal,
            theme: saved.theme === "dark" ? "dark" : "light",
            focusTaskId: typeof saved.focusTaskId === "string" ? saved.focusTaskId : "",
        };
    } catch (error) {
        console.error("Could not load TaskBloom preferences:", error);
        return defaults;
    }
}

function loadAchievements() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE.achievements) || "[]");
        return Array.isArray(saved) ? [...new Set(saved.filter((item) => typeof item === "string"))] : [];
    } catch (error) {
        console.error("Could not load TaskBloom achievements:", error);
        return [];
    }
}

function loadFocusTimer() {
    const defaults = { mode: "focus", remaining: FOCUS_SECONDS, running: false, endAt: 0 };
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE.timer) || "null");
        if (!saved || !["focus", "break"].includes(saved.mode)) return defaults;
        const remaining = saved.running && Number.isFinite(saved.endAt)
            ? Math.max(0, Math.ceil((saved.endAt - Date.now()) / 1000))
            : Number(saved.remaining);
        if (!Number.isFinite(remaining) || remaining < 0) return defaults;
        return {
            mode: saved.mode,
            remaining,
            running: Boolean(saved.running),
            endAt: Number(saved.endAt) || 0,
        };
    } catch (error) {
        console.error("Could not load focus timer:", error);
        return defaults;
    }
}

function saveTasks() {
    try {
        localStorage.setItem(STORAGE.tasks, JSON.stringify(tasks));
        return true;
    } catch (error) {
        console.error("Could not save TaskBloom tasks:", error);
        showToast("Your browser could not save this change.");
        return false;
    }
}

function saveSettings() {
    try {
        localStorage.setItem(STORAGE.settings, JSON.stringify(settings));
        return true;
    } catch (error) {
        console.error("Could not save TaskBloom preferences:", error);
        showToast("Your browser could not save your preferences.");
        return false;
    }
}

function saveAchievements() {
    try {
        localStorage.setItem(STORAGE.achievements, JSON.stringify(achievements));
    } catch (error) {
        console.error("Could not save TaskBloom achievements:", error);
    }
}

function saveFocusTimer() {
    try {
        localStorage.setItem(STORAGE.timer, JSON.stringify(focusTimer));
    } catch (error) {
        console.error("Could not save focus timer:", error);
    }
}

function isOverdue(task, now = new Date()) {
    if (task.completed || !task.dueDate) return false;
    const today = localDateString(now);
    if (task.dueDate < today) return true;
    if (task.dueDate !== today || !task.dueTime) return false;
    const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    return task.dueTime < currentTime;
}

function formatDueDate(task) {
    if (!task.dueDate) return "";
    const [year, month, day] = task.dueDate.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    const formatted = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
    return task.dueTime ? `${formatted} · ${task.dueTime}` : formatted;
}

function dateDistanceLabel(dateText) {
    const today = new Date(`${localDateString()}T00:00:00`);
    const target = new Date(`${dateText}T00:00:00`);
    const days = Math.round((target - today) / 86400000);
    if (days === 0) return "Today";
    if (days === 1) return "Tomorrow";
    if (days < 0) return `${Math.abs(days)} day${days === -1 ? "" : "s"} overdue`;
    return `In ${days} days`;
}

function getVisibleTasks() {
    const term = document.querySelector("#search-input").value.trim().toLocaleLowerCase();
    const today = localDateString();
    let visible = tasks.filter((task) => {
        if (activeCategory && task.category !== activeCategory) return false;
        if (activeView === "today" && task.dueDate !== today) return false;
        if (activeView === "upcoming" && (!task.dueDate || task.dueDate < today)) return false;
        if (activeView === "completed" && !task.completed) return false;
        if (activeView === "focus" && task.id !== settings.focusTaskId) return false;
        if (activeFilter === "pending" && task.completed) return false;
        if (activeFilter === "completed" && !task.completed) return false;
        if (activeFilter === "overdue" && !isOverdue(task)) return false;
        if (selectedCalendarDate && task.dueDate !== selectedCalendarDate) return false;
        if (term) {
            const searchText = `${task.title} ${task.description} ${task.tags.join(" ")}`.toLocaleLowerCase();
            if (!searchText.includes(term)) return false;
        }
        return true;
    });

    visible.sort((a, b) => {
        if (a.pinned !== b.pinned) return Number(b.pinned) - Number(a.pinned);
        if (a.favorite !== b.favorite) return Number(b.favorite) - Number(a.favorite);
        if (document.querySelector("#sort-select").value === "priority") {
            return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.createdAt.localeCompare(a.createdAt);
        }
        if (document.querySelector("#sort-select").value === "due") {
            return (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31")
                || (a.dueTime || "99:99").localeCompare(b.dueTime || "99:99");
        }
        return b.createdAt.localeCompare(a.createdAt);
    });
    return visible;
}

function renderTask(task) {
    const dueMarkup = task.dueDate
        ? `<span class="due-label${isOverdue(task) ? " is-overdue" : ""}">${isOverdue(task) ? "⚠ " : "◷ "}${escapeHtml(formatDueDate(task))}</span>`
        : "";
    const tagsMarkup = task.tags.map((tag) => `<span class="task-tag">#${escapeHtml(tag)}</span>`).join("");
    const cardClasses = [
        "task-card",
        task.pinned ? "is-pinned" : "",
        task.completed ? "is-completed" : "",
    ].filter(Boolean).join(" ");
    const pinLabel = task.pinned ? "Unpin task" : "Pin task";
    const favoriteLabel = task.favorite ? "Remove favorite" : "Add favorite";

    return `<article class="${cardClasses}" data-id="${escapeHtml(task.id)}">
        <input class="task-checkbox" type="checkbox" data-action="complete"
               aria-label="${task.completed ? "Mark incomplete" : "Complete"}: ${escapeHtml(task.title)}"
               ${task.completed ? "checked" : ""}>
        <div class="task-body">
            <div class="task-title-row">
                <h3 class="task-title">${escapeHtml(task.title)}</h3>
                ${task.pinned ? '<span class="badge badge-pinned">Pinned</span>' : ""}
            </div>
            ${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ""}
            <div class="task-meta">
                <span class="badge badge-priority-${task.priority}">${task.priority}</span>
                <span class="badge badge-category">${escapeHtml(CATEGORIES.find((item) => item.name === task.category)?.icon || "")} ${escapeHtml(task.category)}</span>
                ${dueMarkup}${tagsMarkup}
            </div>
        </div>
        <div class="task-actions" aria-label="Task actions">
            <button class="task-action${task.favorite ? " is-favorite" : ""}" type="button" data-action="favorite" aria-label="${favoriteLabel}" title="${favoriteLabel}">${task.favorite ? "★" : "☆"}</button>
            <button class="task-action${task.pinned ? " is-active" : ""}" type="button" data-action="pin" aria-label="${pinLabel}" title="${pinLabel}">⌖</button>
            <button class="task-action" type="button" data-action="edit" aria-label="Edit ${escapeHtml(task.title)}" title="Edit task">✎</button>
            <button class="task-action delete-action" type="button" data-action="delete" aria-label="Delete ${escapeHtml(task.title)}" title="Delete task">⌫</button>
        </div>
    </article>`;
}

function renderTaskList() {
    const visibleTasks = getVisibleTasks();
    const container = document.querySelector("#task-list");
    if (!visibleTasks.length) {
        let heading = "Your list is clear";
        let message = "Add a task to get your day moving.";
        if (activeView === "focus" && !settings.focusTaskId) {
            heading = "Choose one thing to focus on";
            message = "Select a pending task in the focus panel to begin.";
        } else if (tasks.length) {
            heading = "No tasks found";
            message = "Try another view, search term, or filter.";
        }
        container.innerHTML = `<div class="empty-state"><div class="empty-illustration" aria-hidden="true">⌁</div><h3>${heading}</h3><p>${message}</p></div>`;
        return;
    }
    container.innerHTML = visibleTasks.map(renderTask).join("");
}

function getCompletedToday() {
    const today = localDateString();
    return tasks.filter((task) => task.completedAt && localDateString(new Date(task.completedAt)) === today).length;
}

function getWeekDates() {
    const today = new Date();
    const mondayOffset = (today.getDay() + 6) % 7;
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - mondayOffset);
    return Array.from({ length: 7 }, (_, index) => {
        const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
        return { date, key: localDateString(date) };
    });
}

function renderStats() {
    const completed = tasks.filter((task) => task.completed).length;
    const pending = tasks.length - completed;
    const overdue = tasks.filter((task) => isOverdue(task)).length;
    const percent = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
    const completedToday = getCompletedToday();
    const weekly = getWeekDates();
    const completedWeek = tasks.filter((task) => task.completedAt && weekly.some((day) => day.key === localDateString(new Date(task.completedAt)))).length;
    const todayPercent = Math.min(100, Math.round((completedToday / settings.dailyGoal) * 100));

    document.querySelector("#total-count").textContent = tasks.length;
    document.querySelector("#completed-count").textContent = completed;
    document.querySelector("#pending-count").textContent = pending;
    document.querySelector("#overdue-count").textContent = overdue;
    document.querySelector("#filter-all-count").textContent = tasks.length;
    document.querySelector("#nav-all-count").textContent = tasks.length;
    document.querySelector("#nav-today-count").textContent = tasks.filter((task) => task.dueDate === localDateString()).length;
    document.querySelector("#progress-fill").style.width = `${percent}%`;
    document.querySelector("#progress-percent").textContent = `${percent}%`;
    document.querySelector("#progress-fraction").textContent = `${completed} of ${tasks.length} tasks completed`;
    document.querySelector("#progress-track").setAttribute("aria-valuenow", String(percent));
    document.querySelector("#progress-label").textContent = tasks.length && percent === 100
        ? "A garden in full bloom"
        : percent >= 50
            ? "You’re making beautiful progress"
            : tasks.length
                ? "Every small step counts"
                : "A fresh page, a fresh start";

    document.querySelector("#today-completed-count").textContent = completedToday;
    document.querySelector("#daily-goal-copy").textContent = `of ${settings.dailyGoal} tasks toward your daily goal`;
    document.querySelector("#today-progress-fill").style.width = `${todayPercent}%`;
    document.querySelector("#today-progress-note").textContent = completedToday >= settings.dailyGoal
        ? "Daily intention reached. You’re making great progress!"
        : pending > 0 && pending <= 2
            ? `Only ${pending} task${pending === 1 ? "" : "s"} left on your list.`
            : "A little progress is still progress.";

    document.querySelector("#weekly-completed").textContent = completedWeek;
    document.querySelector("#weekly-progress-fill").style.width = `${Math.min(100, completedWeek * 10)}%`;
    document.querySelector("#week-days").innerHTML = weekly.map(({ date, key }) => {
        const count = tasks.filter((task) => task.completedAt && localDateString(new Date(task.completedAt)) === key).length;
        const height = count ? Math.max(14, Math.min(100, count * 30)) : 5;
        const label = new Intl.DateTimeFormat(undefined, { weekday: "narrow" }).format(date);
        return `<div class="week-day" title="${count} completed on ${escapeHtml(key)}"><div class="week-day-bar"><span style="height:${height}%"></span></div><span>${escapeHtml(label)}</span></div>`;
    }).join("");

    document.querySelectorAll(".filter-chip").forEach((button) => {
        button.classList.toggle("active", button.dataset.filter === activeFilter);
    });
}

function plantStage(percent) {
    if (!percent) return { icon: "🌰", title: "A little seed", caption: "Your first step is waiting" };
    if (percent < 50) return { icon: "🌱", title: "A new sprout", caption: "You’ve started growing" };
    if (percent < 75) return { icon: "🌿", title: "Growing steadily", caption: "Look at you putting down roots" };
    if (percent < 100) return { icon: "🌼", title: "Blooming beautifully", caption: "Just a little more to go" };
    return { icon: "🌸", title: "In full bloom", caption: "Every task is complete. Lovely work!" };
}

function renderPlant() {
    const completed = tasks.filter((task) => task.completed).length;
    const percent = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
    const stage = plantStage(percent);
    document.querySelector("#plant-art").textContent = stage.icon;
    document.querySelector("#plant-name").textContent = stage.title;
    document.querySelector("#plant-progress").textContent = tasks.length ? `${percent}% of your tasks complete` : stage.caption;
}

function renderCategories() {
    const container = document.querySelector("#category-nav");
    container.innerHTML = CATEGORIES.map((category) => {
        const count = tasks.filter((task) => task.category === category.name).length;
        const selected = activeCategory === category.name;
        return `<button class="nav-link${selected ? " active" : ""}" type="button" data-category="${escapeHtml(category.name)}" aria-pressed="${selected}">
            <span class="category-emoji" aria-hidden="true">${category.icon}</span>${category.name}<span class="nav-count">${count}</span>
        </button>`;
    }).join("");
}

function renderUpcoming() {
    const today = localDateString();
    const upcoming = tasks.filter((task) => !task.completed && task.dueDate && task.dueDate >= today && !isOverdue(task))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || (a.dueTime || "99:99").localeCompare(b.dueTime || "99:99"))
        .slice(0, 4);
    const container = document.querySelector("#upcoming-list");
    if (!upcoming.length) {
        container.innerHTML = '<p class="upcoming-empty">No upcoming deadlines. Enjoy the breathing room.</p>';
        return;
    }
    container.innerHTML = upcoming.map((task) => {
        const [, month, day] = task.dueDate.split("-").map(Number);
        const date = new Date(new Date().getFullYear(), month - 1, day);
        const monthText = new Intl.DateTimeFormat(undefined, { month: "short" }).format(date);
        return `<div class="upcoming-item"><div class="upcoming-date">${monthText}<strong>${day}</strong></div><div class="upcoming-copy"><strong>${escapeHtml(task.title)}</strong><span>${escapeHtml(dateDistanceLabel(task.dueDate))}${task.dueTime ? ` · ${escapeHtml(task.dueTime)}` : ""}</span></div></div>`;
    }).join("");
}

function renderCalendar() {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    document.querySelector("#calendar-month").textContent = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(calendarMonth);
    const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = Math.ceil((firstOffset + daysInMonth) / 7) * 7;
    const dueDates = new Set(tasks.filter((task) => task.dueDate).map((task) => task.dueDate));
    const today = localDateString();

    document.querySelector("#calendar-grid").innerHTML = Array.from({ length: cells }, (_, index) => {
        const date = new Date(year, month, index - firstOffset + 1);
        const key = localDateString(date);
        const hasDeadline = dueDates.has(key);
        const classes = [
            "calendar-day",
            date.getMonth() !== month ? "is-outside" : "",
            key === today ? "is-today" : "",
            key === selectedCalendarDate ? "is-selected" : "",
            hasDeadline ? "has-deadline" : "",
        ].filter(Boolean).join(" ");
        const label = new Intl.DateTimeFormat(undefined, { dateStyle: "full" }).format(date);
        return `<button class="${classes}" type="button" data-calendar-date="${key}" aria-label="${escapeHtml(label)}${hasDeadline ? ", task deadline" : ""}" aria-pressed="${key === selectedCalendarDate}">${date.getDate()}</button>`;
    }).join("");

    const clearButton = document.querySelector("#clear-date-filter");
    clearButton.hidden = !selectedCalendarDate;
    const note = document.querySelector("#active-filter-note");
    note.hidden = !selectedCalendarDate;
    note.textContent = selectedCalendarDate
        ? `Showing tasks due ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${selectedCalendarDate}T00:00:00`))}.`
        : "";
}

function renderAchievements() {
    const completedEver = tasks.filter((task) => task.completed).length;
    const list = document.querySelector("#achievement-list");
    list.innerHTML = ACHIEVEMENT_MILESTONES.map((item) => {
        const unlocked = achievements.includes(item.id);
        return `<span class="achievement${unlocked ? " unlocked" : ""}" title="${escapeHtml(item.detail)}">${unlocked ? "✦" : "○"} ${escapeHtml(item.title)}</span>`;
    }).join("");
    if (completedEver) updateAchievementUnlocks(completedEver);
}

function updateAchievementUnlocks(completedCount) {
    const newlyUnlocked = ACHIEVEMENT_MILESTONES.filter((item) => completedCount >= item.target && !achievements.includes(item.id));
    if (!newlyUnlocked.length) return;
    achievements = [...achievements, ...newlyUnlocked.map((item) => item.id)];
    saveAchievements();
    document.querySelector("#achievement-list").innerHTML = ACHIEVEMENT_MILESTONES.map((item) => {
        const unlocked = achievements.includes(item.id);
        return `<span class="achievement${unlocked ? " unlocked" : ""}" title="${escapeHtml(item.detail)}">${unlocked ? "✦" : "○"} ${escapeHtml(item.title)}</span>`;
    }).join("");
    newlyUnlocked.forEach((item) => showToast(`Achievement unlocked: ${item.title}.`));
}

function renderProfile() {
    document.querySelector("#profile-name").textContent = settings.displayName;
    const avatar = settings.avatar.trim() || settings.displayName.trim().charAt(0).toUpperCase();
    document.querySelector("#profile-avatar").textContent = avatar;
    document.querySelector("#welcome-heading").innerHTML = `${greetingForNow()}, ${escapeHtml(settings.displayName.split(" ")[0])} <span class="greeting-icon" aria-hidden="true">${greetingIcon()}</span>`;
}

function greetingForNow() {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
}

function greetingIcon() {
    const hour = new Date().getHours();
    if (hour < 12) return "☼";
    if (hour < 18) return "☀";
    return "☾";
}

function renderHeader() {
    const now = new Date();
    document.querySelector("#today-date").textContent = new Intl.DateTimeFormat(undefined, {
        weekday: "long", month: "long", day: "numeric", year: "numeric",
    }).format(now).toUpperCase();
    document.querySelector("#live-clock").textContent = new Intl.DateTimeFormat(undefined, {
        hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).format(now);
    renderProfile();
    const quote = QUOTES[Math.floor((Date.now() / 86400000) % QUOTES.length)];
    document.querySelector("#daily-quote").textContent = quote[0];
    document.querySelector("#quote-author").textContent = `— ${quote[1]}`;
}

function renderViewLabel() {
    const labels = {
        dashboard: "Dashboard",
        all: activeCategory || "My tasks",
        today: "Today",
        upcoming: "Upcoming",
        completed: "Completed",
        focus: "Focus mode",
    };
    document.querySelector("#current-view-label").textContent = labels[activeView] || "Dashboard";
    document.querySelectorAll(".primary-nav [data-view]").forEach((button) => {
        button.classList.toggle("active", button.dataset.view === activeView);
    });
}

function renderApp() {
    renderHeader();
    renderViewLabel();
    renderStats();
    renderPlant();
    renderCategories();
    renderTaskList();
    renderUpcoming();
    renderCalendar();
    renderAchievements();
    renderFocusSelect();
}

function showToast(message, actionLabel = "", action = null) {
    const toast = document.createElement("div");
    toast.className = "toast";
    const copy = document.createElement("span");
    copy.className = "toast-message";
    copy.textContent = message;
    toast.append(copy);
    if (actionLabel && typeof action === "function") {
        const actionButton = document.createElement("button");
        actionButton.className = "toast-action";
        actionButton.type = "button";
        actionButton.textContent = actionLabel;
        actionButton.addEventListener("click", () => {
            action();
            toast.remove();
        }, { once: true });
        toast.append(actionButton);
    }
    const closeButton = document.createElement("button");
    closeButton.className = "toast-close";
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "Dismiss notification");
    closeButton.textContent = "×";
    closeButton.addEventListener("click", () => toast.remove(), { once: true });
    toast.append(closeButton);
    el.toastRegion.append(toast);
    window.setTimeout(() => toast.remove(), 6000);
}

function openTaskDialog(task = null) {
    editingTaskId = task ? task.id : null;
    el.taskForm.reset();
    el.taskDialogTitle.textContent = task ? "Update task" : "Create a task";
    el.saveTaskButton.textContent = task ? "Save changes" : "Create task";
    el.taskTitle.value = task ? task.title : "";
    el.taskDescription.value = task ? task.description : "";
    el.taskPriority.value = task ? task.priority : "medium";
    el.taskCategory.value = task ? task.category : activeCategory || "Personal";
    el.taskDueDate.value = task ? task.dueDate : "";
    el.taskDueTime.value = task ? task.dueTime : "";
    el.taskTags.value = task ? task.tags.join(", ") : "";
    el.taskDialog.showModal();
    window.requestAnimationFrame(() => el.taskTitle.focus());
}

function submitTaskForm(event) {
    event.preventDefault();
    if (!el.taskForm.reportValidity()) return;

    const title = el.taskTitle.value.trim();
    if (!title) {
        el.taskTitle.setCustomValidity("Please enter a task title.");
        el.taskTitle.reportValidity();
        el.taskTitle.setCustomValidity("");
        return;
    }
    if (el.taskDueTime.value && !el.taskDueDate.value) {
        el.taskDueDate.setCustomValidity("Choose a due date when adding a due time.");
        el.taskDueDate.reportValidity();
        el.taskDueDate.setCustomValidity("");
        return;
    }

    const now = new Date().toISOString();
    const values = {
        title: title.slice(0, 120),
        description: el.taskDescription.value.trim().slice(0, 500),
        priority: el.taskPriority.value,
        category: el.taskCategory.value,
        dueDate: el.taskDueDate.value,
        dueTime: el.taskDueTime.value,
        tags: [...new Set(el.taskTags.value.split(",").map((tag) => tag.trim()).filter(Boolean))].slice(0, 10),
        updatedAt: now,
    };

    if (editingTaskId) {
        const task = tasks.find((item) => item.id === editingTaskId);
        if (!task) {
            showToast("That task is no longer in your list.");
            el.taskDialog.close();
            return;
        }
        Object.assign(task, values);
        saveTasks();
        el.taskDialog.close();
        renderApp();
        showToast("Your task has been updated.");
        return;
    }

    const task = normalizeTask({
        ...values, id: createId(), completed: false, pinned: false, favorite: false, createdAt: now,
    });
    tasks.unshift(task);
    saveTasks();
    el.taskDialog.close();
    renderApp();
    showToast("Task planted. You’ve got this.");
}

function deleteTask(taskId, card) {
    const index = tasks.findIndex((task) => task.id === taskId);
    if (index < 0) return;
    const task = tasks[index];
    if (!window.confirm(`Delete “${task.title}”? You can undo this for a few seconds.`)) return;
    card.classList.add("is-removing");

    window.setTimeout(() => {
        tasks = tasks.filter((item) => item.id !== taskId);
        if (settings.focusTaskId === taskId) {
            settings.focusTaskId = "";
            saveSettings();
        }
        saveTasks();
        renderApp();
        showToast("Task removed.", "Undo", () => {
            if (tasks.some((item) => item.id === task.id)) return;
            tasks.splice(Math.min(index, tasks.length), 0, task);
            saveTasks();
            renderApp();
            showToast("Task restored.");
        });
    }, 210);
}

function celebrateCompletion() {
    const layer = document.querySelector("#confetti-layer");
    const colors = ["#a895d3", "#d5c3eb", "#c58eae", "#7966a5", "#e3d8f2"];
    for (let index = 0; index < 38; index += 1) {
        const piece = document.createElement("span");
        piece.className = "confetti-piece";
        piece.style.left = `${Math.random() * 100}%`;
        piece.style.background = colors[index % colors.length];
        piece.style.setProperty("--drift", `${Math.round(Math.random() * 200 - 100)}px`);
        piece.style.animationDelay = `${Math.random() * 250}ms`;
        layer.append(piece);
        window.setTimeout(() => piece.remove(), 1900);
    }
}

function handleTaskAction(event) {
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    const card = actionButton.closest(".task-card");
    if (!card) return;
    const task = tasks.find((item) => item.id === card.dataset.id);
    if (!task) return;

    switch (actionButton.dataset.action) {
        case "favorite":
            task.favorite = !task.favorite;
            task.updatedAt = new Date().toISOString();
            saveTasks();
            renderApp();
            showToast(task.favorite ? "Added to favorites." : "Removed from favorites.");
            break;
        case "pin":
            task.pinned = !task.pinned;
            task.updatedAt = new Date().toISOString();
            saveTasks();
            renderApp();
            showToast(task.pinned ? "Pinned near the top." : "Task unpinned.");
            break;
        case "edit":
            openTaskDialog(task);
            break;
        case "delete":
            deleteTask(task.id, card);
            break;
    }
}

function handleCompletion(event) {
    if (!event.target.matches('[data-action="complete"]')) return;
    const card = event.target.closest(".task-card");
    const task = tasks.find((item) => item.id === card?.dataset.id);
    if (!task) return;

    const allPreviouslyDone = tasks.length > 0 && tasks.every((item) => item.completed);
    task.completed = event.target.checked;
    task.completedAt = task.completed ? new Date().toISOString() : "";
    task.updatedAt = new Date().toISOString();
    if (task.completed && settings.focusTaskId === task.id) {
        settings.focusTaskId = "";
        saveSettings();
        if (focusTimer.running && focusTimer.mode === "focus") {
            focusTimer.remaining = Math.max(0, Math.ceil((focusTimer.endAt - Date.now()) / 1000));
            focusTimer.running = false;
            focusTimer.endAt = 0;
            window.clearInterval(timerInterval);
            timerInterval = null;
            saveFocusTimer();
        }
    }
    saveTasks();

    if (task.completed) {
        const completedCount = tasks.filter((item) => item.completed).length;
        updateAchievementUnlocks(completedCount);
        showToast(completedCount >= settings.dailyGoal ? "You’re making great progress!" : "Nicely done. One small step forward.");
        if (!allPreviouslyDone && tasks.length > 0 && tasks.every((item) => item.completed)) {
            celebrateCompletion();
        }
    } else {
        showToast("Task moved back to your list.");
    }
    renderApp();
}

function changeView(view) {
    activeView = view;
    activeCategory = null;
    selectedCalendarDate = null;
    activeFilter = view === "completed" ? "completed" : "all";
    renderApp();
    closeSidebar();
}

function handleCategoryClick(event) {
    const button = event.target.closest("[data-category]");
    if (!button) return;
    activeCategory = button.dataset.category;
    activeView = "all";
    activeFilter = "all";
    selectedCalendarDate = null;
    renderApp();
    closeSidebar();
}

function toggleTheme(theme = null) {
    settings.theme = theme || (settings.theme === "dark" ? "light" : "dark");
    document.documentElement.dataset.theme = settings.theme;
    saveSettings();
    updateThemeButtons();
}

function updateThemeButtons() {
    const isDark = settings.theme === "dark";
    document.querySelectorAll(".theme-toggle, .top-theme-toggle").forEach((button) => {
        button.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
        button.querySelector(".theme-icon").textContent = isDark ? "☀" : "☾";
    });
}

function openSettings() {
    document.querySelector("#setting-name").value = settings.displayName;
    document.querySelector("#setting-avatar").value = settings.avatar;
    document.querySelector("#setting-goal").value = settings.dailyGoal;
    document.querySelector("#setting-theme").value = settings.theme;
    document.querySelector("#settings-dialog").showModal();
}

function savePreferences(event) {
    event.preventDefault();
    const name = document.querySelector("#setting-name").value.trim();
    const goal = Number(document.querySelector("#setting-goal").value);
    if (!name || !Number.isInteger(goal) || goal < 1 || goal > 50) {
        showToast("Enter a name and a daily goal between 1 and 50.");
        return;
    }
    settings.displayName = name.slice(0, 40);
    settings.avatar = document.querySelector("#setting-avatar").value.trim().slice(0, 4);
    settings.dailyGoal = goal;
    settings.theme = document.querySelector("#setting-theme").value === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = settings.theme;
    saveSettings();
    updateThemeButtons();
    document.querySelector("#settings-dialog").close();
    renderApp();
    showToast("Your preferences have been saved.");
}

function renderFocusSelect() {
    const select = document.querySelector("#focus-task-select");
    const pending = tasks.filter((task) => !task.completed);
    if (settings.focusTaskId && !pending.some((task) => task.id === settings.focusTaskId)) {
        settings.focusTaskId = "";
        saveSettings();
    }
    select.innerHTML = '<option value="">Select a pending task</option>' + pending.map((task) =>
        `<option value="${escapeHtml(task.id)}">${escapeHtml(task.title)}</option>`).join("");
    select.value = settings.focusTaskId;
}

function renderTimer() {
    const remaining = focusTimer.running ? Math.max(0, Math.ceil((focusTimer.endAt - Date.now()) / 1000)) : focusTimer.remaining;
    const minutes = Math.floor(remaining / 60);
    const seconds = remaining % 60;
    document.querySelector("#timer-display").textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    document.querySelector("#timer-mode").textContent = focusTimer.mode === "focus" ? "Focus · 25 minutes" : "Break · 5 minutes";
    document.querySelector("#timer-start").textContent = focusTimer.running ? "Pause session" : focusTimer.mode === "focus" ? "Start focus" : "Start break";
    document.querySelector("#timer-break").textContent = focusTimer.mode === "break" ? "Back to focus" : "Take a break";
}

function completeTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    focusTimer.running = false;
    focusTimer.endAt = 0;
    if (focusTimer.mode === "focus") {
        focusTimer.mode = "break";
        focusTimer.remaining = BREAK_SECONDS;
        showToast("Your focus session is complete. Time to take a little break.");
    } else {
        focusTimer.mode = "focus";
        focusTimer.remaining = FOCUS_SECONDS;
        showToast("Break complete. Ready to focus again?");
    }
    saveFocusTimer();
    renderTimer();
}

function tickTimer() {
    if (!focusTimer.running) return;
    focusTimer.remaining = Math.max(0, Math.ceil((focusTimer.endAt - Date.now()) / 1000));
    if (focusTimer.remaining === 0) {
        completeTimer();
        return;
    }
    renderTimer();
}

function toggleTimer() {
    if (!focusTimer.running && focusTimer.mode === "focus" && !settings.focusTaskId) {
        showToast("Choose one task before starting a focus session.");
        return;
    }
    if (focusTimer.running) {
        focusTimer.remaining = Math.max(0, Math.ceil((focusTimer.endAt - Date.now()) / 1000));
        focusTimer.running = false;
        focusTimer.endAt = 0;
        clearInterval(timerInterval);
        timerInterval = null;
    } else {
        if (focusTimer.remaining <= 0) focusTimer.remaining = focusTimer.mode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS;
        focusTimer.running = true;
        focusTimer.endAt = Date.now() + focusTimer.remaining * 1000;
        if (!timerInterval) timerInterval = window.setInterval(tickTimer, 250);
    }
    saveFocusTimer();
    renderTimer();
}

function setTimerMode(mode) {
    clearInterval(timerInterval);
    timerInterval = null;
    focusTimer = {
        mode,
        remaining: mode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS,
        running: false,
        endAt: 0,
    };
    saveFocusTimer();
    renderTimer();
    showToast(mode === "break" ? "A five-minute breather is ready." : "Ready for another focus session.");
}

function renderApp() {
    renderHeader();
    renderViewLabel();
    renderStats();
    renderPlant();
    renderCategories();
    renderTaskList();
    renderUpcoming();
    renderCalendar();
    renderAchievements();
    renderFocusSelect();
    renderTimer();
}

function renderCalendar() {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    document.querySelector("#calendar-month").textContent = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(calendarMonth);
    const firstOffset = (new Date(year, month, 1).getDay() + 6) % 7;
    const monthDays = new Date(year, month + 1, 0).getDate();
    const cellCount = Math.ceil((firstOffset + monthDays) / 7) * 7;
    const dueDates = new Set(tasks.filter((task) => task.dueDate).map((task) => task.dueDate));
    const today = localDateString();
    document.querySelector("#calendar-grid").innerHTML = Array.from({ length: cellCount }, (_, index) => {
        const date = new Date(year, month, index - firstOffset + 1);
        const dateKey = localDateString(date);
        const hasDeadline = dueDates.has(dateKey);
        const classes = [
            "calendar-day",
            date.getMonth() !== month ? "is-outside" : "",
            dateKey === today ? "is-today" : "",
            dateKey === selectedCalendarDate ? "is-selected" : "",
            hasDeadline ? "has-deadline" : "",
        ].filter(Boolean).join(" ");
        const label = new Intl.DateTimeFormat(undefined, { dateStyle: "full" }).format(date);
        return `<button class="${classes}" type="button" data-calendar-date="${dateKey}" aria-label="${escapeHtml(label)}${hasDeadline ? ", task deadline" : ""}" aria-pressed="${dateKey === selectedCalendarDate}">${date.getDate()}</button>`;
    }).join("");

    const clearButton = document.querySelector("#clear-date-filter");
    clearButton.hidden = !selectedCalendarDate;
    const note = document.querySelector("#active-filter-note");
    note.hidden = !selectedCalendarDate;
    note.textContent = selectedCalendarDate
        ? `Showing tasks due ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(`${selectedCalendarDate}T00:00:00`))}.`
        : "";
}

function renderUpcoming() {
    const today = localDateString();
    const upcoming = tasks.filter((task) => !task.completed && task.dueDate && task.dueDate >= today)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || (a.dueTime || "99:99").localeCompare(b.dueTime || "99:99"))
        .slice(0, 4);
    const container = document.querySelector("#upcoming-list");
    if (!upcoming.length) {
        container.innerHTML = '<p class="upcoming-empty">No upcoming deadlines. Enjoy the breathing room.</p>';
        return;
    }
    container.innerHTML = upcoming.map((task) => {
        const [, month, day] = task.dueDate.split("-").map(Number);
        const [year] = task.dueDate.split("-").map(Number);
        const date = new Date(year, month - 1, day);
        const monthText = new Intl.DateTimeFormat(undefined, { month: "short" }).format(date);
        return `<div class="upcoming-item"><div class="upcoming-date">${monthText}<strong>${day}</strong></div><div class="upcoming-copy"><strong>${escapeHtml(task.title)}</strong><span>${escapeHtml(dateDistanceLabel(task.dueDate))}${task.dueTime ? ` · ${escapeHtml(task.dueTime)}` : ""}</span></div></div>`;
    }).join("");
}

function renderViewLabel() {
    const labels = { dashboard: "Dashboard", all: activeCategory || "My tasks", today: "Today", upcoming: "Upcoming", completed: "Completed", focus: "Focus mode" };
    document.querySelector("#current-view-label").textContent = labels[activeView] || "Dashboard";
    document.querySelectorAll(".primary-nav [data-view]").forEach((button) => {
        button.classList.toggle("active", button.dataset.view === activeView);
    });
}

function updateThemeButtons() {
    document.querySelectorAll(".theme-toggle, .top-theme-toggle").forEach((button) => {
        button.setAttribute("aria-label", settings.theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
        button.querySelector(".theme-icon").textContent = settings.theme === "dark" ? "☼" : "☾";
    });
}

function changeTheme(theme = null) {
    settings.theme = theme || (settings.theme === "dark" ? "light" : "dark");
    document.documentElement.dataset.theme = settings.theme;
    saveSettings();
    updateThemeButtons();
}

function openSettings() {
    document.querySelector("#setting-name").value = settings.displayName;
    document.querySelector("#setting-avatar").value = settings.avatar;
    document.querySelector("#setting-goal").value = settings.dailyGoal;
    document.querySelector("#setting-theme").value = settings.theme;
    document.querySelector("#settings-dialog").showModal();
}

function closeSidebar() {
    el.sidebar.classList.remove("is-open");
    el.sidebarScrim.classList.remove("is-visible");
}

function initCalendar() {
    document.querySelector("#calendar-prev").addEventListener("click", () => {
        calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1);
        renderCalendar();
    });
    document.querySelector("#calendar-next").addEventListener("click", () => {
        calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1);
        renderCalendar();
    });
    document.querySelector("#calendar-grid").addEventListener("click", (event) => {
        const dayButton = event.target.closest("[data-calendar-date]");
        if (!dayButton) return;
        const clickedDate = dayButton.dataset.calendarDate;
        selectedCalendarDate = selectedCalendarDate === clickedDate ? null : clickedDate;
        activeView = "all";
        activeCategory = null;
        activeFilter = "all";
        renderApp();
    });
    document.querySelector("#clear-date-filter").addEventListener("click", () => {
        selectedCalendarDate = null;
        renderApp();
    });
}

function exportData() {
    const backup = {
        app: "TaskBloom",
        version: 1,
        exportedAt: new Date().toISOString(),
        tasks,
        settings,
        achievements,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `taskbloom-backup-${localDateString()}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Your TaskBloom backup is ready.");
}

async function importData(file) {
    if (!file) return;
    try {
        const parsed = JSON.parse(await file.text());
        const imported = Array.isArray(parsed) ? parsed : parsed?.tasks;
        if (!Array.isArray(imported)) throw new Error("This file does not contain a TaskBloom task list.");
        const usedIds = new Set(tasks.map((task) => task.id));
        const valid = imported.map((task) => normalizeTask(task, usedIds)).filter(Boolean);
        if (!valid.length && imported.length) throw new Error("No valid tasks were found in this file.");
        tasks = [...valid, ...tasks];
        saveTasks();
        renderApp();
        showToast(`Imported ${valid.length} task${valid.length === 1 ? "" : "s"}.`);
    } catch (error) {
        console.error("Could not import TaskBloom backup:", error);
        showToast(error instanceof SyntaxError ? "That file is not valid JSON." : error.message);
    }
}

function clearCompleted() {
    const completedCount = tasks.filter((task) => task.completed).length;
    if (!completedCount) {
        showToast("There are no completed tasks to clear.");
        return;
    }
    if (!window.confirm(`Clear ${completedCount} completed task${completedCount === 1 ? "" : "s"}?`)) return;
    tasks = tasks.filter((task) => !task.completed);
    saveTasks();
    renderApp();
    showToast(`Cleared ${completedCount} completed task${completedCount === 1 ? "" : "s"}.`);
}

function init() {
    document.documentElement.dataset.theme = settings.theme;
    updateThemeButtons();
    renderApp();

    if (focusTimer.running) {
        if (focusTimer.remaining === 0) completeTimer();
        else timerInterval = window.setInterval(tickTimer, 250);
    }
    window.setInterval(() => {
        const now = new Date();
        document.querySelector("#live-clock").textContent = new Intl.DateTimeFormat(undefined, {
            hour: "2-digit", minute: "2-digit", second: "2-digit",
        }).format(now);
        document.querySelector("#today-date").textContent = new Intl.DateTimeFormat(undefined, {
            weekday: "long", month: "long", day: "numeric", year: "numeric",
        }).format(now).toUpperCase();
    }, 1000);

    document.querySelectorAll("[data-view]").forEach((button) => {
        button.addEventListener("click", () => {
            activeView = button.dataset.view;
            activeCategory = null;
            selectedCalendarDate = null;
            activeFilter = activeView === "completed" ? "completed" : "all";
            renderApp();
            closeSidebar();
        });
    });
    document.querySelectorAll(".filter-chip").forEach((button) => {
        button.addEventListener("click", () => {
            activeView = "all";
            activeCategory = null;
            selectedCalendarDate = null;
            activeFilter = button.dataset.filter;
            renderApp();
        });
    });
    el.search.addEventListener("input", () => {
        window.clearTimeout(searchDebounce);
        searchDebounce = window.setTimeout(renderTaskList, 160);
    });
    el.sort.addEventListener("change", renderTaskList);
    el.taskList.addEventListener("click", handleTaskAction);
    el.taskList.addEventListener("change", handleCompletion);
    el.categoryNav.addEventListener("click", (event) => {
        const button = event.target.closest("[data-category]");
        if (!button) return;
        activeCategory = button.dataset.category;
        activeView = "all";
        activeFilter = "all";
        selectedCalendarDate = null;
        renderApp();
        closeSidebar();
    });

    document.querySelector("#open-create-modal").addEventListener("click", () => openTaskDialog());
    document.querySelector("#open-create-modal-small").addEventListener("click", () => openTaskDialog());
    document.querySelector("#close-dialog").addEventListener("click", () => el.taskDialog.close());
    document.querySelector("#cancel-dialog").addEventListener("click", () => el.taskDialog.close());
    el.taskForm.addEventListener("submit", submitTaskForm);

    document.querySelector("#settings-button").addEventListener("click", openSettings);
    document.querySelector("#settings-top-button").addEventListener("click", openSettings);
    document.querySelector("#close-settings").addEventListener("click", () => el.settingsDialog.close());
    document.querySelector("#cancel-settings").addEventListener("click", () => el.settingsDialog.close());
    el.settingsForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const name = document.querySelector("#setting-name").value.trim();
        const goal = Number(document.querySelector("#setting-goal").value);
        if (!name || !Number.isInteger(goal) || goal < 1 || goal > 50) {
            showToast("Enter a name and a daily goal between 1 and 50.");
            return;
        }
        settings.displayName = name.slice(0, 40);
        settings.avatar = document.querySelector("#setting-avatar").value.trim().slice(0, 4);
        settings.dailyGoal = goal;
        settings.theme = document.querySelector("#setting-theme").value === "dark" ? "dark" : "light";
        document.documentElement.dataset.theme = settings.theme;
        saveSettings();
        updateThemeButtons();
        el.settingsDialog.close();
        renderApp();
        showToast("Your preferences have been saved.");
    });
    document.querySelectorAll(".theme-toggle, .top-theme-toggle").forEach((button) => {
        button.addEventListener("click", () => changeTheme());
    });

    document.querySelector("#focus-task-select").addEventListener("change", (event) => {
        settings.focusTaskId = event.target.value;
        saveSettings();
        activeView = "focus";
        activeCategory = null;
        activeFilter = "all";
        renderApp();
        showToast(settings.focusTaskId ? "One task, one clear focus." : "Choose a task whenever you’re ready.");
    });
    document.querySelector("#timer-start").addEventListener("click", () => {
        if (!focusTimer.running && focusTimer.mode === "focus" && !settings.focusTaskId) {
            showToast("Choose one task before starting a focus session.");
            return;
        }
        if (focusTimer.running) {
            focusTimer.remaining = Math.max(0, Math.ceil((focusTimer.endAt - Date.now()) / 1000));
            focusTimer.running = false;
            focusTimer.endAt = 0;
            window.clearInterval(timerInterval);
            timerInterval = null;
        } else {
            if (focusTimer.remaining <= 0) focusTimer.remaining = focusTimer.mode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS;
            focusTimer.running = true;
            focusTimer.endAt = Date.now() + focusTimer.remaining * 1000;
            if (!timerInterval) timerInterval = window.setInterval(tickTimer, 250);
        }
        saveFocusTimer();
        renderTimer();
    });
    document.querySelector("#timer-break").addEventListener("click", () => {
        const nextMode = focusTimer.mode === "break" ? "focus" : "break";
        window.clearInterval(timerInterval);
        timerInterval = null;
        focusTimer = { mode: nextMode, remaining: nextMode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS, running: false, endAt: 0 };
        saveFocusTimer();
        renderTimer();
        showToast(nextMode === "break" ? "A five-minute breather is ready." : "Ready for another focus session.");
    });
    document.querySelector("#timer-reset").addEventListener("click", () => {
        window.clearInterval(timerInterval);
        timerInterval = null;
        focusTimer = { mode: focusTimer.mode, remaining: focusTimer.mode === "focus" ? FOCUS_SECONDS : BREAK_SECONDS, running: false, endAt: 0 };
        saveFocusTimer();
        renderTimer();
        showToast("Focus timer reset.");
    });

    document.querySelector("#export-button").addEventListener("click", exportData);
    document.querySelector("#import-button").addEventListener("click", () => document.querySelector("#import-file").click());
    document.querySelector("#import-file").addEventListener("change", (event) => {
        importData(event.target.files[0]);
        event.target.value = "";
    });
    document.querySelector("#clear-completed-button").addEventListener("click", clearCompleted);
    initCalendar();

    document.querySelector("#mobile-menu").addEventListener("click", () => {
        el.sidebar.classList.add("is-open");
        el.sidebarScrim.classList.add("is-visible");
    });
    el.sidebarScrim.addEventListener("click", closeSidebar);
    document.addEventListener("keydown", (event) => {
        const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName);
        if (event.key === "/" && !typing) {
            event.preventDefault();
            el.search.focus();
        } else if (event.key.toLowerCase() === "n" && !typing && !el.taskDialog.open && !el.settingsDialog.open) {
            event.preventDefault();
            openTaskDialog();
        } else if (event.key === "Escape") {
            closeSidebar();
        }
    });
}

init();
