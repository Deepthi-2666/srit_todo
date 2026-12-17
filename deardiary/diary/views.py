import calendar
import json
import time
from collections import defaultdict
from datetime import date, timedelta

import bleach
from django.conf import settings
from django.contrib import messages
from django.contrib.auth import get_user_model, login
from django.contrib.auth.decorators import login_required
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import UploadedFile
from django.core.paginator import Paginator
from django.db import IntegrityError, models, transaction
from django.db.models import Count, Q
from django.http import FileResponse, Http404, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.utils.html import strip_tags
from django.utils.safestring import mark_safe
from django.views.decorators.http import require_POST, require_http_methods

from .forms import (
    AlbumForm,
    BackupUploadForm,
    BucketListItemForm,
    DiaryEntryForm,
    DreamEntryForm,
    FutureLetterForm,
    GoalForm,
    GratitudeEntryForm,
    HabitCheckInForm,
    HabitForm,
    ImportantEventForm,
    MemoryForm,
    MoodForm,
    PrivatePinForm,
    QuickNoteForm,
    ReflectionEntryForm,
    RegistrationForm,
    UserProfileForm,
    VoiceNoteForm,
)
from .models import (
    Album,
    BucketListItem,
    DiaryDraft,
    DiaryEntry,
    DreamEntry,
    FutureLetter,
    Goal,
    GratitudeEntry,
    Habit,
    HabitCheckIn,
    ImportantEvent,
    Memory,
    Mood,
    QuickNote,
    ReflectionEntry,
    UserProfile,
    VoiceNote,
)

RICH_TEXT_TAGS = ["p", "br", "strong", "em", "u", "h2", "h3", "ul", "ol", "li", "blockquote", "a"]
QUOTE_BANK = [
    ("Almost everything will work again if you unplug it for a few minutes, including you.", "Anne Lamott"),
    ("The secret of getting ahead is getting started.", "Mark Twain"),
    ("In the middle of difficulty lies opportunity.", "Albert Einstein"),
    ("Be where you are; otherwise you will miss your life.", "Buddha"),
    ("There is no greater agony than bearing an untold story inside you.", "Maya Angelou"),
]

MODULES = {
    "quick-notes": {
        "title": "Quick notes", "singular": "quick note", "model": QuickNote, "form": QuickNoteForm,
        "search": ("title", "content"), "columns": ("title", "color", "updated_at"),
    },
    "reflections": {
        "title": "Personal reflections", "singular": "reflection", "model": ReflectionEntry, "form": ReflectionEntryForm,
        "search": ("prompt", "answer", "period"), "columns": ("period", "reflected_for", "prompt"),
    },
    "goals": {
        "title": "Goals", "singular": "goal", "model": Goal, "form": GoalForm,
        "search": ("title", "description", "status"), "columns": ("title", "cadence", "status", "target_date"),
    },
    "habits": {
        "title": "Habits", "singular": "habit", "model": Habit, "form": HabitForm,
        "search": ("name", "description", "frequency"), "columns": ("name", "frequency", "is_active"),
    },
    "habit-checkins": {
        "title": "Habit check-ins", "singular": "habit check-in", "model": HabitCheckIn, "form": HabitCheckInForm,
        "search": ("note",), "columns": ("habit", "checked_on", "note"), "form_kwargs": True,
    },
    "important-dates": {
        "title": "Important dates", "singular": "important date", "model": ImportantEvent, "form": ImportantEventForm,
        "search": ("title", "description", "category"), "columns": ("title", "event_date", "category", "repeats_yearly"),
    },
    "dreams": {
        "title": "Dream journal", "singular": "dream", "model": DreamEntry, "form": DreamEntryForm,
        "search": ("title", "description"), "columns": ("title", "dreamed_on", "is_favorite"),
    },
    "gratitude": {
        "title": "Gratitude journal", "singular": "gratitude entry", "model": GratitudeEntry, "form": GratitudeEntryForm,
        "search": ("item_one", "item_two", "item_three", "reflection"), "columns": ("logged_for", "item_one", "item_two", "item_three"),
    },
    "future-letters": {
        "title": "Letters to my future self", "singular": "future letter", "model": FutureLetter, "form": FutureLetterForm,
        "search": ("title",), "columns": ("title", "unlock_at"),
    },
    "bucket-list": {
        "title": "Bucket list", "singular": "bucket-list item", "model": BucketListItem, "form": BucketListItemForm,
        "search": ("title", "description", "category"), "columns": ("title", "category", "is_completed"),
    },
    "albums": {
        "title": "Photo albums", "singular": "album", "model": Album, "form": AlbumForm,
        "search": ("name", "description"), "columns": ("name", "description", "updated_at"),
    },
    "voice-notes": {
        "title": "Voice journal", "singular": "voice note", "model": VoiceNote, "form": VoiceNoteForm,
        "search": ("title",), "columns": ("title", "recorded_at", "entry"), "form_kwargs": True,
    },
}

BACKUP_MODELS = [
    Mood, DiaryEntry, Album, Memory, QuickNote, Goal, Habit, HabitCheckIn,
    ImportantEvent, DreamEntry, GratitudeEntry, ReflectionEntry, FutureLetter, BucketListItem, VoiceNote,
]
BACKUP_LIMIT_PER_MODEL = 3000
PRIVATE_UNLOCK_SESSION_KEY = "private_diary_unlock"


def _safe_content(value):
    return bleach.clean(
        value or "",
        tags=RICH_TEXT_TAGS,
        attributes={"a": ["href", "title"]},
        protocols=["http", "https", "mailto"],
        strip=True,
    )


def _private_pin_is_unlocked(request):
    profile = UserProfile.objects.filter(user=request.user).only("private_pin_hash").first()
    if not profile or not profile.private_pin_hash:
        return True
    unlock = request.session.get(PRIVATE_UNLOCK_SESSION_KEY, {})
    if (
        isinstance(unlock, dict)
        and unlock.get("user_id") == str(request.user.pk)
        and unlock.get("expires_at", 0) > int(time.time())
    ):
        return True
    request.session.pop(PRIVATE_UNLOCK_SESSION_KEY, None)
    return False


def _lock_private_rows(request, queryset):
    profile = UserProfile.objects.filter(user=request.user).only("private_pin_hash").first()
    if profile and profile.private_pin_hash and not _private_pin_is_unlocked(request):
        return queryset.filter(is_private=False)
    return queryset


def _visible_memories(request, queryset):
    now = timezone.now()
    queryset = queryset.filter(
        Q(locked_until__isnull=True) | Q(locked_until__lte=now),
    ).filter(
        Q(entry__isnull=True) | Q(entry__locked_until__isnull=True) | Q(entry__locked_until__lte=now),
    )
    if not _private_pin_is_unlocked(request):
        queryset = queryset.filter(Q(entry__isnull=True) | Q(entry__is_private=False))
    return queryset


def _visible_voice_notes(request, queryset):
    now = timezone.now()
    queryset = queryset.filter(
        Q(entry__isnull=True) | Q(entry__locked_until__isnull=True) | Q(entry__locked_until__lte=now),
    )
    if not _private_pin_is_unlocked(request):
        queryset = queryset.filter(Q(entry__isnull=True) | Q(entry__is_private=False))
    return queryset


def _owned_or_404(model, user, pk):
    return get_object_or_404(model.objects.filter(owner=user), pk=pk)


def register(request):
    if request.user.is_authenticated:
        return redirect("dashboard")
    form = RegistrationForm(request.POST or None)
    if request.method == "POST" and form.is_valid():
        user = form.save()
        user.email = form.cleaned_data["email"].strip().lower()
        user.save(update_fields=["email"])
        profile, _ = UserProfile.objects.get_or_create(user=user)
        profile.display_name = user.first_name
        profile.save(update_fields=["display_name", "updated_at"])
        login(request, user)
        messages.success(request, "Your private diary space is ready.")
        return redirect("dashboard")
    return render(request, "registration/register.html", {"form": form})


@login_required
def dashboard(request):
    today = timezone.localdate()
    now = timezone.now()
    entries = DiaryEntry.objects.filter(owner=request.user)
    visible_entries = _lock_private_rows(
        request,
        entries.filter(Q(locked_until__isnull=True) | Q(locked_until__lte=now)),
    )
    today_entries = visible_entries.filter(entry_date=today)
    entry_dates = set(entries.values_list("entry_date", flat=True))
    streak = 0
    day = today if today in entry_dates else today - timedelta(days=1)
    while day in entry_dates:
        streak += 1
        day -= timedelta(days=1)

    month_counts = list(
        entries.filter(entry_date__year=today.year, entry_date__month=today.month)
        .values("entry_date").annotate(total=Count("id")).order_by("entry_date")
    )
    mood_counts = list(
        Mood.objects.filter(owner=request.user, logged_for__gte=today - timedelta(days=6), logged_for__lte=today)
        .values("feeling").annotate(total=Count("id")).order_by("-total")
    )
    on_this_day_entries = visible_entries.exclude(entry_date__year=today.year).filter(
        entry_date__month=today.month, entry_date__day=today.day
    )[:4]
    on_this_day_memories = _visible_memories(request, Memory.objects.filter(
        owner=request.user,
        memory_date__month=today.month,
        memory_date__day=today.day,
    ))[:4]
    upcoming = ImportantEvent.objects.filter(owner=request.user, event_date__gte=today, event_date__lte=today + timedelta(days=60))[:5]
    today_mood = Mood.objects.filter(owner=request.user, logged_for=today).first()
    all_word_count = sum(len(text.split()) for text in entries.values_list("content", flat=True))
    entry_count = entries.count()
    return render(request, "diary/dashboard.html", {
        "today": today,
        "now": now,
        "today_entries": today_entries[:3],
        "total_entries": entry_count,
        "total_memories": _visible_memories(request, Memory.objects.filter(owner=request.user)).count(),
        "writing_streak": streak,
        "word_count": all_word_count,
        "monthly_activity": month_counts,
        "mood_counts": mood_counts,
        "today_mood": today_mood,
        "recent_entries": visible_entries.select_related("mood")[:6],
        "upcoming_events": upcoming,
        "on_this_day_entries": on_this_day_entries,
        "on_this_day_memories": on_this_day_memories,
        "quote": QUOTE_BANK[(today.toordinal() + int(request.user.pk)) % len(QUOTE_BANK)],
    })


@login_required
def diary_list(request):
    today = timezone.localdate()
    now = timezone.now()
    queryset = _lock_private_rows(
        request,
        DiaryEntry.objects.filter(owner=request.user).select_related("mood"),
    )
    query = request.GET.get("q", "").strip()[:100]
    timeframe = request.GET.get("when", "")
    if query:
        search_match = (
            Q(title__icontains=query) | Q(content__icontains=query) | Q(category__icontains=query)
            | Q(mood__feeling__icontains=query) | Q(tags__icontains=query)
        )
        parsed_date = parse_date(query)
        if parsed_date:
            search_match |= Q(entry_date=parsed_date)
        queryset = queryset.filter(search_match).distinct()
    date_range = {
        "today": (today, today),
        "week": (today - timedelta(days=today.weekday()), today),
        "month": (today.replace(day=1), today),
        "year": (today.replace(month=1, day=1), today),
    }
    if timeframe in date_range:
        start, end = date_range[timeframe]
        queryset = queryset.filter(entry_date__range=(start, end))
    if request.GET.get("favorite") == "1":
        queryset = queryset.filter(is_favorite=True)
    if request.GET.get("archived") == "1":
        queryset = queryset.filter(is_archived=True)
    else:
        queryset = queryset.filter(is_archived=False)
    queryset = queryset.filter(Q(locked_until__isnull=True) | Q(locked_until__lte=now))
    paginator = Paginator(queryset, 12)
    page_obj = paginator.get_page(request.GET.get("page"))
    return render(request, "diary/diary_list.html", {
        "page_obj": page_obj,
        "query": query,
        "when": timeframe,
        "favorite": request.GET.get("favorite") == "1",
        "archived": request.GET.get("archived") == "1",
    })


@login_required
@require_http_methods(["GET", "POST"])
def entry_editor(request, pk=None):
    entry = _owned_or_404(DiaryEntry, request.user, pk) if pk else None
    if entry and entry.is_private and not _private_pin_is_unlocked(request):
        return redirect("private_unlock")
    if entry and entry.is_time_locked:
        messages.info(request, "This time-capsule entry is still sealed.")
        return redirect("entry_detail", pk=entry.pk)

    initial = {}
    if not entry:
        draft = DiaryDraft.objects.filter(owner=request.user).first()
        if draft:
            initial.update({"title": draft.title, "content": draft.content})
        requested_date = parse_date(request.GET.get("date", ""))
        if requested_date:
            initial["entry_date"] = requested_date

    if request.method == "POST":
        form = DiaryEntryForm(request.POST, request.FILES, instance=entry, user=request.user)
        if form.is_valid():
            saved = form.save(commit=False)
            saved.owner = request.user
            saved.save()
            form.save_m2m()
            if not entry:
                DiaryDraft.objects.filter(owner=request.user).delete()
            messages.success(request, "Your entry was saved.")
            return redirect("entry_detail", pk=saved.pk)
    else:
        form = DiaryEntryForm(instance=entry, initial=initial, user=request.user)

    display_content = mark_safe(_safe_content(form["content"].value() or ""))
    return render(request, "diary/diary_editor.html", {
        "form": form,
        "entry": entry,
        "display_content": display_content,
        "is_new": entry is None,
    })


@login_required
def entry_detail(request, pk):
    entry = _owned_or_404(DiaryEntry, request.user, pk)
    if entry.is_private and not _private_pin_is_unlocked(request):
        return redirect("private_unlock")
    locked = entry.is_time_locked
    safe_content = mark_safe(_safe_content(entry.content)) if not locked else ""
    return render(request, "diary/diary_detail.html", {
        "entry": entry,
        "locked": locked,
        "safe_content": safe_content,
        "memories": _visible_memories(request, entry.memories.filter(owner=request.user)),
    })


@login_required
@require_http_methods(["GET", "POST"])
def entry_delete(request, pk):
    entry = _owned_or_404(DiaryEntry, request.user, pk)
    if entry.is_private and not _private_pin_is_unlocked(request):
        return redirect("private_unlock")
    if request.method == "POST":
        entry.delete()
        messages.success(request, "Entry deleted.")
        return redirect("diary_list")
    return render(request, "diary/confirm_delete.html", {"object": entry, "object_label": "diary entry", "cancel_url": "diary_list"})


@login_required
@require_POST
def entry_toggle(request, pk):
    entry = _owned_or_404(DiaryEntry, request.user, pk)
    if entry.is_private and not _private_pin_is_unlocked(request):
        return JsonResponse({"error": "Unlock your private corner first."}, status=403)
    if entry.is_time_locked:
        return JsonResponse({"error": "This entry is still sealed."}, status=403)
    field = request.POST.get("field")
    if field not in {"is_favorite", "is_archived"}:
        return JsonResponse({"error": "Unsupported entry action."}, status=400)
    setattr(entry, field, not getattr(entry, field))
    entry.save(update_fields=[field, "updated_at"])
    return JsonResponse({"field": field, "value": getattr(entry, field)})


@login_required
@require_POST
def save_draft(request):
    try:
        payload = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "Draft must be valid JSON."}, status=400)
    if not isinstance(payload, dict):
        return JsonResponse({"error": "Draft must be a JSON object."}, status=400)
    title = payload.get("title", "")
    content = payload.get("content", "")
    if not isinstance(title, str) or not isinstance(content, str):
        return JsonResponse({"error": "Draft title and content must be text."}, status=400)
    if len(title) > 180 or len(content) > 60_000:
        return JsonResponse({"error": "Draft is too large."}, status=400)
    draft, _ = DiaryDraft.objects.update_or_create(
        owner=request.user,
        defaults={"title": title.strip(), "content": _safe_content(content)},
    )
    return JsonResponse({"saved": True, "updated_at": timezone.localtime(draft.updated_at).isoformat()})


@login_required
def memory_list(request):
    query = request.GET.get("q", "").strip()[:100]
    memories = _visible_memories(
        request,
        Memory.objects.filter(owner=request.user).select_related("album", "entry"),
    )
    if query:
        memories = memories.filter(Q(caption__icontains=query) | Q(description__icontains=query) | Q(album__name__icontains=query))
    album_id = request.GET.get("album")
    if album_id:
        memories = memories.filter(album_id=album_id)
    page_obj = Paginator(memories, 16).get_page(request.GET.get("page"))
    return render(request, "diary/memories.html", {
        "page_obj": page_obj,
        "query": query,
        "albums": Album.objects.filter(owner=request.user),
        "selected_album": album_id or "",
    })


@login_required
@require_http_methods(["GET", "POST"])
def memory_form(request, pk=None):
    memory = _owned_or_404(Memory, request.user, pk) if pk else None
    if memory and memory.is_time_locked:
        raise Http404
    if memory and memory.entry_id and memory.entry.is_time_locked:
        raise Http404
    if memory and memory.entry_id and memory.entry.is_private and not _private_pin_is_unlocked(request):
        return redirect("private_unlock")
    form = MemoryForm(
        request.POST or None,
        request.FILES or None,
        instance=memory,
        user=request.user,
        private_unlocked=_private_pin_is_unlocked(request),
    )
    if request.method == "POST" and form.is_valid():
        saved = form.save(commit=False)
        saved.owner = request.user
        saved.save()
        messages.success(request, "Memory saved to your vault.")
        return redirect("memory_list")
    return render(request, "diary/memory_form.html", {"form": form, "memory": memory})


@login_required
@require_http_methods(["GET", "POST"])
def memory_delete(request, pk):
    memory = _owned_or_404(Memory, request.user, pk)
    if memory.is_time_locked or (memory.entry_id and memory.entry.is_time_locked):
        raise Http404
    if memory.entry_id and memory.entry.is_private and not _private_pin_is_unlocked(request):
        return redirect("private_unlock")
    if request.method == "POST":
        memory.delete()
        messages.success(request, "Memory deleted.")
        return redirect("memory_list")
    return render(request, "diary/confirm_delete.html", {"object": memory, "object_label": "memory", "cancel_url": "memory_list"})


@login_required
@require_POST
def memory_toggle_favorite(request, pk):
    memory = _owned_or_404(Memory, request.user, pk)
    if memory.is_time_locked or (memory.entry_id and memory.entry.is_time_locked):
        return JsonResponse({"error": "This memory is still sealed."}, status=403)
    if memory.entry_id and memory.entry.is_private and not _private_pin_is_unlocked(request):
        return JsonResponse({"error": "Unlock your private corner first."}, status=403)
    memory.is_favorite = not memory.is_favorite
    memory.save(update_fields=["is_favorite", "updated_at"])
    return JsonResponse({"is_favorite": memory.is_favorite})


@login_required
def mood_tracker(request):
    today = timezone.localdate()
    recent = Mood.objects.filter(owner=request.user, logged_for__gte=today - timedelta(days=29), logged_for__lte=today)
    mood_by_day = {item.logged_for: item for item in recent}
    mood_calendar = [
        {"date": today - timedelta(days=offset), "mood": mood_by_day.get(today - timedelta(days=offset))}
        for offset in range(29, -1, -1)
    ]
    weekly = list(
        Mood.objects.filter(owner=request.user, logged_for__gte=today - timedelta(days=6), logged_for__lte=today)
        .order_by("logged_for")
    )
    month_counts = list(
        Mood.objects.filter(owner=request.user, logged_for__year=today.year, logged_for__month=today.month)
        .values("feeling").annotate(total=Count("id")).order_by("-total")
    )
    max_mood_count = max((item["total"] for item in month_counts), default=0)
    for item in month_counts:
        item["percent"] = round(item["total"] / max_mood_count * 100) if max_mood_count else 0
    return render(request, "diary/mood_tracker.html", {
        "today": today,
        "today_mood": Mood.objects.filter(owner=request.user, logged_for=today).first(),
        "mood_calendar": mood_calendar,
        "weekly_moods": weekly,
        "month_counts": month_counts,
        "mood_choices": Mood.Feeling.choices,
    })


@login_required
@require_http_methods(["GET", "POST"])
def mood_form(request, pk=None):
    mood = _owned_or_404(Mood, request.user, pk) if pk else None
    requested_date = parse_date(request.GET.get("date", ""))
    form = MoodForm(
        request.POST or None,
        instance=mood,
        initial={"logged_for": requested_date or timezone.localdate()} if not mood else None,
    )
    if request.method == "POST" and form.is_valid():
        saved = form.save(commit=False)
        saved.owner = request.user
        try:
            with transaction.atomic():
                saved.save()
        except IntegrityError:
            form.add_error("logged_for", "A mood check-in already exists for that day. Edit it from your mood history.")
        else:
            messages.success(request, "Mood check-in saved.")
            return redirect("mood_tracker")
    return render(request, "diary/mood_form.html", {"form": form, "mood": mood})


@login_required
@require_http_methods(["GET", "POST"])
def mood_delete(request, pk):
    mood = _owned_or_404(Mood, request.user, pk)
    if request.method == "POST":
        mood.delete()
        messages.success(request, "Mood check-in deleted.")
        return redirect("mood_tracker")
    return render(request, "diary/confirm_delete.html", {"object": mood, "object_label": "mood check-in", "cancel_url": "mood_tracker"})


@login_required
def calendar_view(request):
    today = timezone.localdate()
    try:
        year, month = [int(value) for value in request.GET.get("month", "").split("-")]
        if not 1 <= month <= 12 or not 1 <= year <= 9998:
            raise ValueError
    except (ValueError, TypeError):
        year, month = today.year, today.month
    first_day = date(year, month, 1)
    last_day = date(year, month, calendar.monthrange(year, month)[1])
    entry_filter = request.GET.get("category", "")
    entries_qs = _lock_private_rows(
        request,
        DiaryEntry.objects.filter(
            owner=request.user,
            entry_date__range=(first_day, last_day),
        ).filter(Q(locked_until__isnull=True) | Q(locked_until__lte=timezone.now())),
    )
    if entry_filter in DiaryEntry.Category.values:
        entries_qs = entries_qs.filter(category=entry_filter)
    entries_by_day = defaultdict(list)
    for entry in entries_qs.select_related("mood"):
        entries_by_day[entry.entry_date].append(entry)

    moods_by_day = {item.logged_for: item for item in Mood.objects.filter(owner=request.user, logged_for__range=(first_day, last_day))}
    memories_by_day = defaultdict(list)
    for memory in _visible_memories(
        request,
        Memory.objects.filter(owner=request.user, memory_date__range=(first_day, last_day)),
    ):
        memories_by_day[memory.memory_date].append(memory)

    events_by_day = defaultdict(list)
    for event in ImportantEvent.objects.filter(owner=request.user):
        event_day = event.event_date
        if event.repeats_yearly:
            try:
                event_day = event_day.replace(year=year)
            except ValueError:
                event_day = date(year, 2, 28)
        if first_day <= event_day <= last_day:
            events_by_day[event_day].append(event)

    weeks = []
    for week in calendar.Calendar(firstweekday=0).monthdayscalendar(year, month):
        days = []
        for day_number in week:
            current = date(year, month, day_number) if day_number else None
            days.append({
                "date": current,
                "in_month": bool(day_number),
                "entries": entries_by_day.get(current, []) if current else [],
                "mood": moods_by_day.get(current) if current else None,
                "memories": memories_by_day.get(current, []) if current else [],
                "events": events_by_day.get(current, []) if current else [],
                "is_today": current == today,
            })
        weeks.append(days)
    previous_month = (first_day - timedelta(days=1)).strftime("%Y-%m")
    next_month = (last_day + timedelta(days=1)).strftime("%Y-%m")
    return render(request, "diary/calendar.html", {
        "weeks": weeks,
        "month_title": first_day.strftime("%B %Y"),
        "month_value": first_day.strftime("%Y-%m"),
        "previous_month": previous_month,
        "next_month": next_month,
        "categories": DiaryEntry.Category.choices,
        "selected_category": entry_filter,
    })


def _module_config(module):
    config = MODULES.get(module)
    if not config:
        raise Http404("Organizer module not found.")
    return config


def _module_form(config, request, instance=None):
    kwargs = {"instance": instance} if instance else {}
    if request.method == "POST":
        kwargs.update({"data": request.POST, "files": request.FILES})
    if config.get("form_kwargs"):
        kwargs["user"] = request.user
    if config["form"] is VoiceNoteForm:
        kwargs["private_unlocked"] = _private_pin_is_unlocked(request)
    return config["form"](**kwargs)


def _module_rows(config, objects):
    columns = config["columns"]
    display = [
        {
            "id": item.pk,
            "sealed": isinstance(item, FutureLetter) and item.is_sealed,
            "has_audio": bool(item.audio) if isinstance(item, VoiceNote) else False,
            "values": [
                ("A sealed letter" if field == "title" else "Opens " + timezone.localtime(item.unlock_at).strftime("%b %d, %Y"))
                if isinstance(item, FutureLetter) and item.is_sealed
                else str(getattr(item, field) or "—")
                for field in columns
            ],
        }
        for item in objects
    ]
    return display, columns


@login_required
def module_list(request, module):
    config = _module_config(module)
    queryset = config["model"].objects.filter(owner=request.user)
    if module == "voice-notes":
        queryset = _visible_voice_notes(request, queryset)
    if not queryset.ordered:
        queryset = queryset.order_by("-created_at")
    if module == "future-letters":
        queryset = queryset.order_by("unlock_at")
    query = request.GET.get("q", "").strip()[:100]
    if query:
        condition = Q()
        for field in config["search"]:
            condition |= Q(**{f"{field}__icontains": query})
        queryset = queryset.filter(condition)
    page_obj = Paginator(queryset, 20).get_page(request.GET.get("page"))
    rows, columns = _module_rows(config, page_obj.object_list)
    return render(request, "diary/module_list.html", {
        "module": module,
        "module_title": config["title"],
        "singular": config["singular"],
        "page_obj": page_obj,
        "rows": rows,
        "columns": columns,
        "query": query,
        "sealed_ids": {str(item.pk) for item in page_obj.object_list if isinstance(item, FutureLetter) and item.is_sealed},
    })


@login_required
@require_http_methods(["GET", "POST"])
def module_create(request, module):
    config = _module_config(module)
    form = _module_form(config, request)
    if request.method == "POST" and form.is_valid():
        item = form.save(commit=False)
        item.owner = request.user
        try:
            item.full_clean()
            item.save()
            form.save_m2m() if hasattr(form, "save_m2m") else None
        except (ValidationError, IntegrityError) as error:
            form.add_error(None, "This item could not be saved. Check your fields and any existing daily record.")
        else:
            messages.success(request, f"{config['singular'].capitalize()} saved.")
            return redirect("module_list", module=module)
    return render(request, "diary/module_form.html", {
        "module": module, "module_title": config["title"], "singular": config["singular"], "form": form, "is_new": True,
    })


@login_required
@require_http_methods(["GET", "POST"])
def module_edit(request, module, pk):
    config = _module_config(module)
    item = _owned_or_404(config["model"], request.user, pk)
    if isinstance(item, VoiceNote) and item.entry_id:
        if item.entry.is_time_locked:
            raise Http404
        if item.entry.is_private and not _private_pin_is_unlocked(request):
            return redirect("private_unlock")
    if isinstance(item, FutureLetter) and item.is_sealed:
        messages.info(request, "This letter is sealed until its opening date.")
        return redirect("module_list", module=module)
    form = _module_form(config, request, instance=item)
    if request.method == "POST" and form.is_valid():
        updated = form.save(commit=False)
        updated.owner = request.user
        try:
            updated.full_clean()
            updated.save()
            form.save_m2m() if hasattr(form, "save_m2m") else None
        except (ValidationError, IntegrityError):
            form.add_error(None, "This item could not be updated. Check your fields and any existing daily record.")
        else:
            messages.success(request, f"{config['singular'].capitalize()} updated.")
            return redirect("module_list", module=module)
    return render(request, "diary/module_form.html", {
        "module": module, "module_title": config["title"], "singular": config["singular"], "form": form, "is_new": False, "item": item,
    })


@login_required
@require_http_methods(["GET", "POST"])
def module_delete(request, module, pk):
    config = _module_config(module)
    item = _owned_or_404(config["model"], request.user, pk)
    if isinstance(item, VoiceNote) and item.entry_id:
        if item.entry.is_time_locked:
            raise Http404
        if item.entry.is_private and not _private_pin_is_unlocked(request):
            return redirect("private_unlock")
    if request.method == "POST":
        item.delete()
        messages.success(request, f"{config['singular'].capitalize()} deleted.")
        return redirect("module_list", module=module)
    return render(request, "diary/confirm_delete.html", {
        "object": item, "object_label": config["singular"], "cancel_url": "module_list", "cancel_kwargs": {"module": module},
    })


@login_required
@require_http_methods(["GET", "POST"])
def settings_view(request):
    profile, _ = UserProfile.objects.get_or_create(user=request.user)
    form = UserProfileForm(request.POST or None, request.FILES or None, instance=profile, user=request.user)
    if request.method == "POST" and form.is_valid():
        saved_profile = form.save()
        request.user.email = form.cleaned_data["email"]
        request.user.save(update_fields=["email"])
        saved_profile.save()
        messages.success(request, "Your preferences were updated.")
        return redirect("settings")
    return render(request, "diary/settings.html", {
        "form": form,
        "pin_enabled": bool(profile.private_pin_hash),
    })


@login_required
def private_unlock(request):
    profile, _ = UserProfile.objects.get_or_create(user=request.user)
    if not profile.private_pin_hash:
        return redirect("private_space")
    if _private_pin_is_unlocked(request):
        return redirect("private_space")
    if request.method == "POST":
        attempts = request.session.get("private_pin_attempts", {"count": 0, "locked_until": 0})
        if not isinstance(attempts, dict):
            attempts = {"count": 0, "locked_until": 0}
        if attempts.get("locked_until", 0) > int(time.time()):
            messages.error(request, "Too many attempts. Please wait a few minutes before trying again.")
            return render(request, "diary/private_unlock.html")
        pin = request.POST.get("pin", "")
        from django.contrib.auth.hashers import check_password

        if check_password(pin, profile.private_pin_hash):
            request.session.pop("private_pin_attempts", None)
            request.session[PRIVATE_UNLOCK_SESSION_KEY] = {
                "user_id": str(request.user.pk),
                "expires_at": int(time.time()) + 600,
            }
            messages.success(request, "Private corner unlocked for 10 minutes.")
            return redirect("private_space")
        attempts["count"] = attempts.get("count", 0) + 1
        if attempts["count"] >= 5:
            attempts = {"count": 0, "locked_until": int(time.time()) + 300}
            messages.error(request, "Too many attempts. Your PIN is paused for five minutes.")
        else:
            messages.error(request, "That PIN did not match. Please try again.")
        request.session["private_pin_attempts"] = attempts
    return render(request, "diary/private_unlock.html")


@login_required
def private_space(request):
    if not _private_pin_is_unlocked(request):
        return redirect("private_unlock")
    now = timezone.now()
    entries = DiaryEntry.objects.filter(owner=request.user, is_private=True).filter(
        Q(locked_until__isnull=True) | Q(locked_until__lte=now)
    ).select_related("mood")
    return render(request, "diary/private_space.html", {
        "entries": entries[:40],
        "memories": Memory.objects.filter(owner=request.user, entry__is_private=True).filter(
            Q(locked_until__isnull=True) | Q(locked_until__lte=now)
        )[:8],
        "pin_enabled": bool(UserProfile.objects.filter(user=request.user).values_list("private_pin_hash", flat=True).first()),
    })


@login_required
@require_POST
def private_pin_settings(request):
    profile, _ = UserProfile.objects.get_or_create(user=request.user)
    form = PrivatePinForm(request.POST, profile=profile)
    if form.is_valid():
        from django.contrib.auth.hashers import make_password

        if form.cleaned_data["remove_pin"]:
            profile.private_pin_hash = ""
            request.session.pop(PRIVATE_UNLOCK_SESSION_KEY, None)
            message = "Your private PIN was removed."
        else:
            profile.private_pin_hash = make_password(form.cleaned_data["new_pin"])
            request.session.pop(PRIVATE_UNLOCK_SESSION_KEY, None)
            message = "Your new private PIN is set."
        profile.save(update_fields=["private_pin_hash", "updated_at"])
        messages.success(request, message)
    else:
        for error in form.non_field_errors():
            messages.error(request, error)
        for field in form:
            for error in field.errors:
                messages.error(request, error)
    return redirect("settings")


@login_required
@require_POST
def toggle_theme(request):
    profile, _ = UserProfile.objects.get_or_create(user=request.user)
    theme = request.POST.get("theme", "")
    if theme not in UserProfile.Theme.values:
        return JsonResponse({"error": "Choose a valid theme."}, status=400)
    profile.theme = theme
    profile.save(update_fields=["theme", "updated_at"])
    return JsonResponse({"theme": profile.theme})


@login_required
def timeline(request):
    items = []
    entry_queryset = _lock_private_rows(
        request,
        DiaryEntry.objects.filter(owner=request.user).filter(
            Q(locked_until__isnull=True) | Q(locked_until__lte=timezone.now())
        ),
    )
    for entry in entry_queryset.only("id", "title", "entry_date", "category", "created_at"):
        items.append({"date": entry.entry_date, "kind": "Diary", "title": entry.title, "url": "entry_detail", "pk": entry.pk})
    memory_queryset = _visible_memories(request, Memory.objects.filter(owner=request.user))
    for memory in memory_queryset.only("id", "caption", "memory_date"):
        items.append({"date": memory.memory_date, "kind": "Memory", "title": memory.caption, "url": "memory_list", "pk": memory.pk})
    for event in ImportantEvent.objects.filter(owner=request.user).only("id", "title", "event_date", "category"):
        items.append({"date": event.event_date, "kind": event.get_category_display(), "title": event.title, "url": "module_list", "pk": event.pk})
    items.sort(key=lambda item: (item["date"], item["title"]), reverse=True)
    return render(request, "diary/timeline.html", {"items": items[:100]})


@login_required
def recap(request):
    today = timezone.localdate()
    period = "month" if request.GET.get("period") == "month" else "year"
    if period == "month":
        start, end = today.replace(day=1), today
        title = today.strftime("%B %Y")
    else:
        start, end = today.replace(month=1, day=1), today
        title = str(today.year)
    entries = _lock_private_rows(
        request,
        DiaryEntry.objects.filter(owner=request.user, entry_date__range=(start, end)).filter(
            Q(locked_until__isnull=True) | Q(locked_until__lte=timezone.now())
        ),
    )
    words = sum(len(text.split()) for text in entries.values_list("content", flat=True))
    mood_totals = list(
        Mood.objects.filter(owner=request.user, logged_for__range=(start, end))
        .values("feeling").annotate(total=Count("id")).order_by("-total")
    )
    return render(request, "diary/recap.html", {
        "year": today.year,
        "period": period,
        "period_title": title,
        "entry_count": entries.count(),
        "memory_count": _visible_memories(
            request,
            Memory.objects.filter(owner=request.user, memory_date__range=(start, end)),
        ).count(),
        "word_count": words,
        "mood_totals": mood_totals,
    })


@login_required
def global_search(request):
    query = request.GET.get("q", "").strip()[:100]
    timeframe = request.GET.get("when", "")
    today = timezone.localdate()
    date_range = {
        "today": (today, today),
        "week": (today - timedelta(days=today.weekday()), today),
        "month": (today.replace(day=1), today),
        "year": (today.replace(month=1, day=1), today),
    }
    entry_queryset = _lock_private_rows(
        request,
        DiaryEntry.objects.filter(owner=request.user).filter(
            Q(locked_until__isnull=True) | Q(locked_until__lte=timezone.now())
        ).select_related("mood"),
    )
    memory_queryset = _visible_memories(request, Memory.objects.filter(owner=request.user))
    if query:
        entry_match = Q(title__icontains=query) | Q(content__icontains=query) | Q(category__icontains=query) | Q(mood__feeling__icontains=query) | Q(tags__icontains=query)
        parsed_date = parse_date(query)
        if parsed_date:
            entry_match |= Q(entry_date=parsed_date)
        entry_queryset = entry_queryset.filter(entry_match).distinct()
        memory_queryset = memory_queryset.filter(Q(caption__icontains=query) | Q(description__icontains=query) | Q(album__name__icontains=query))
    if timeframe in date_range:
        start, end = date_range[timeframe]
        entry_queryset = entry_queryset.filter(entry_date__range=(start, end))
        memory_queryset = memory_queryset.filter(memory_date__range=(start, end))
    if request.GET.get("favorite") == "1":
        entry_queryset = entry_queryset.filter(is_favorite=True)
        memory_queryset = memory_queryset.filter(is_favorite=True)
    if request.GET.get("archived") == "1":
        entry_queryset = entry_queryset.filter(is_archived=True)
    else:
        entry_queryset = entry_queryset.filter(is_archived=False)

    hits = []
    for entry in entry_queryset.order_by("-entry_date")[:500]:
        hits.append({"date": entry.entry_date, "kind": "Diary entry", "title": entry.title, "preview": strip_tags(entry.content)[:180], "url": "entry_detail", "pk": entry.pk})
    for memory in memory_queryset.order_by("-memory_date")[:500]:
        hits.append({"date": memory.memory_date, "kind": "Memory", "title": memory.caption, "preview": memory.description[:180], "url": "memory_list", "pk": memory.pk})
    hits.sort(key=lambda hit: hit["date"], reverse=True)
    page_obj = Paginator(hits, 20).get_page(request.GET.get("page"))
    return render(request, "diary/search_results.html", {
        "page_obj": page_obj,
        "query": query,
        "when": timeframe,
        "favorite": request.GET.get("favorite") == "1",
        "archived": request.GET.get("archived") == "1",
    })


@login_required
def entry_export_json(request):
    if not _private_pin_is_unlocked(request):
        return redirect("private_unlock")
    ids = request.GET.getlist("ids")
    entries = DiaryEntry.objects.filter(owner=request.user).filter(
        Q(locked_until__isnull=True) | Q(locked_until__lte=timezone.now())
    )
    if ids:
        entries = entries.filter(pk__in=ids)
    data = [{
        "title": entry.title,
        "content": entry.content,
        "entry_date": entry.entry_date.isoformat(),
        "category": entry.category,
        "tags": entry.tags,
        "location": entry.location,
        "weather": entry.weather,
        "mood": entry.mood.feeling if entry.mood_id else None,
        "created_at": entry.created_at.isoformat(),
    } for entry in entries.select_related("mood")]
    response = JsonResponse({"format": "deardiary-entries-v1", "entries": data}, json_dumps_params={"ensure_ascii": False, "indent": 2})
    response["Content-Disposition"] = 'attachment; filename="deardiary-entries.json"'
    return response


@login_required
def entry_print(request):
    if not _private_pin_is_unlocked(request):
        return redirect("private_unlock")
    ids = request.GET.getlist("ids")
    entries = DiaryEntry.objects.filter(owner=request.user).filter(
        Q(locked_until__isnull=True) | Q(locked_until__lte=timezone.now())
    )
    if ids:
        entries = entries.filter(pk__in=ids)
    entries = entries.select_related("mood")
    printable_entries = [{
        "entry_date": entry.entry_date,
        "category": entry.get_category_display(),
        "title": entry.title,
        "content": mark_safe(_safe_content(entry.content)),
    } for entry in entries]
    return render(request, "diary/print_entries.html", {"entries": printable_entries, "printed_at": timezone.localtime()})


def _serialize_model_item(item):
    serialized = {"id": str(item.pk)}
    for field in item._meta.fields:
        if field.name in {"id", "owner", "created_at", "updated_at"} or isinstance(field, models.FileField):
            continue
        if field.is_relation:
            value = getattr(item, field.attname)
            serialized[field.name] = str(value) if value else None
        else:
            value = getattr(item, field.attname)
            serialized[field.name] = value.isoformat() if hasattr(value, "isoformat") else value
    return serialized


def _backup_data(user):
    records = {}
    total = 0
    for model in BACKUP_MODELS:
        items = model.objects.filter(owner=user)
        rows = [_serialize_model_item(item) for item in items]
        records[model.__name__] = rows
        total += len(rows)
    profile = UserProfile.objects.filter(user=user).first()
    return {
        "schema_version": 1,
        "created_at": timezone.now().isoformat(),
        "profile": {
            "display_name": profile.display_name if profile else "",
            "theme": profile.theme if profile else "light",
            "timezone_name": profile.timezone_name if profile else settings.TIME_ZONE,
        },
        "records": records,
        "record_count": total,
        "media_included": False,
    }


@login_required
def backup_export(request):
    if not _private_pin_is_unlocked(request):
        return redirect("private_unlock")
    payload = _backup_data(request.user)
    response = JsonResponse(payload, json_dumps_params={"ensure_ascii": False, "indent": 2})
    response["Content-Disposition"] = 'attachment; filename="deardiary-backup.json"'
    return response


@login_required
@require_http_methods(["GET", "POST"])
def backup_restore(request):
    if not _private_pin_is_unlocked(request):
        return redirect("private_unlock")
    form = BackupUploadForm(request.POST or None, request.FILES or None)
    if request.method == "POST" and form.is_valid():
        upload: UploadedFile = form.cleaned_data["backup_file"]
        try:
            payload = json.loads(upload.read().decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("The backup must be a JSON object.")
            if payload.get("schema_version") != 1 or not isinstance(payload.get("records"), dict):
                raise ValueError("This is not a supported DearDiary backup.")
            rows_by_model = payload["records"]
            total = sum(len(rows) for rows in rows_by_model.values() if isinstance(rows, list))
            if total > BACKUP_LIMIT_PER_MODEL * len(BACKUP_MODELS):
                raise ValueError("This backup contains too many records.")
            old_to_new = {}
            restored = 0
            with transaction.atomic():
                for model in BACKUP_MODELS:
                    rows = rows_by_model.get(model.__name__, [])
                    if not isinstance(rows, list) or len(rows) > BACKUP_LIMIT_PER_MODEL:
                        raise ValueError(f"Invalid record list for {model.__name__}.")
                    for row in rows:
                        if not isinstance(row, dict):
                            raise ValueError(f"Invalid {model.__name__} record.")
                        old_id = str(row.get("id", ""))
                        values = {}
                        for field in model._meta.fields:
                            if field.name in {"id", "owner", "created_at", "updated_at"} or field.name not in row or isinstance(field, models.FileField):
                                continue
                            value = row[field.name]
                            if field.is_relation:
                                if value is None:
                                    values[field.name] = None
                                    continue
                                target_model = field.remote_field.model
                                mapped_id = old_to_new.get((target_model.__name__, str(value)))
                                if mapped_id is None:
                                    existing = target_model.objects.filter(owner=request.user, pk=value).first()
                                    mapped_id = existing.pk if existing else None
                                if mapped_id is None and not field.null:
                                    raise ValueError(f"A related {target_model.__name__} record is missing.")
                                values[field.name] = target_model.objects.filter(owner=request.user, pk=mapped_id).first() if mapped_id else None
                            else:
                                values[field.name] = field.to_python(value)
                        item = model(owner=request.user, **values)
                        item.full_clean()
                        item.save()
                        if old_id:
                            old_to_new[(model.__name__, old_id)] = item.pk
                        restored += 1
                profile_values = payload.get("profile", {})
                if isinstance(profile_values, dict):
                    profile, _ = UserProfile.objects.get_or_create(user=request.user)
                    for key in ("display_name", "theme", "timezone_name"):
                        if key in profile_values:
                            setattr(profile, key, profile_values[key])
                    profile.full_clean()
                    profile.save()
        except (UnicodeDecodeError, json.JSONDecodeError, ValueError, TypeError, ValidationError, IntegrityError, KeyError) as exc:
            messages.error(request, f"Backup could not be restored: {exc}")
        else:
            messages.success(request, f"Restored {restored} records. Uploaded photos and audio are not included in JSON backups.")
            return redirect("settings")
    return render(request, "diary/backup_restore.html", {"form": form})


@login_required
def protected_media(request, kind, pk):
    candidates = {
        "memory": (Memory, "image", "image"),
        "entry": (DiaryEntry, "attachment", "attachment"),
        "voice": (VoiceNote, "audio", "audio"),
    }
    if kind == "avatar":
        profile = get_object_or_404(UserProfile, user=request.user)
        stored_file = profile.avatar
        file_kind = "image"
    else:
        candidate = candidates.get(kind)
        if not candidate:
            raise Http404
        model, field_name, file_kind = candidate
        item = _owned_or_404(model, request.user, pk)
        if getattr(item, "is_time_locked", False):
            raise Http404
        if kind == "entry" and item.is_private and not _private_pin_is_unlocked(request):
            return redirect("private_unlock")
        if kind in {"memory", "voice"} and item.entry_id:
            if item.entry.is_time_locked:
                raise Http404
            if item.entry.is_private and not _private_pin_is_unlocked(request):
                return redirect("private_unlock")
        stored_file = getattr(item, field_name)
    if not stored_file:
        raise Http404
    suffix = stored_file.name.rsplit(".", 1)[-1].lower() if "." in stored_file.name else ""
    content_types = {
        "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp",
        "mp3": "audio/mpeg", "wav": "audio/wav", "ogg": "audio/ogg", "m4a": "audio/mp4",
        "webm": "audio/webm", "pdf": "application/pdf", "txt": "text/plain", "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }
    content_type = content_types.get(suffix, "application/octet-stream")
    attachment = request.GET.get("download") == "1" or (file_kind == "attachment" and content_type not in {"image/jpeg", "image/png", "image/webp"})
    try:
        response = FileResponse(stored_file.open("rb"), content_type=content_type, as_attachment=attachment, filename=stored_file.name.rsplit("/", 1)[-1])
    except OSError as exc:
        raise Http404 from exc
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    response["Content-Security-Policy"] = "default-src 'none'; sandbox"
    return response
