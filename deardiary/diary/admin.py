from django.contrib import admin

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


@admin.register(DiaryEntry)
class DiaryEntryAdmin(admin.ModelAdmin):
    list_display = ("title", "owner", "entry_date", "category", "is_archived", "created_at")
    list_filter = ("category", "is_archived", "is_favorite")
    search_fields = ("title", "content", "owner__username")
    readonly_fields = ("created_at", "updated_at")


@admin.register(Memory)
class MemoryAdmin(admin.ModelAdmin):
    list_display = ("caption", "owner", "memory_date", "album", "is_favorite")
    list_filter = ("is_favorite", "memory_date")
    search_fields = ("caption", "owner__username")


admin.site.register([
    UserProfile, Mood, DiaryDraft, Album, QuickNote, Goal, Habit, HabitCheckIn, ReflectionEntry,
    ImportantEvent, DreamEntry, GratitudeEntry, FutureLetter, BucketListItem, VoiceNote,
])
