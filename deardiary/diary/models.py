from io import BytesIO
from pathlib import PurePosixPath
from uuid import uuid4

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import UploadedFile
from django.core.validators import FileExtensionValidator
from django.db import models
from django.db.models.fields.files import FieldFile
from django.utils import timezone
from PIL import Image, UnidentifiedImageError


def private_upload_path(instance, filename, folder):
    suffix = PurePosixPath(filename).suffix.lower()
    return f"users/{instance.owner_id}/{folder}/{uuid4().hex}{suffix}"


def validate_image_upload(upload):
    if upload.size > 8 * 1024 * 1024:
        raise ValidationError("Images must be 8 MB or smaller.")
    try:
        upload.seek(0)
        with Image.open(BytesIO(upload.read())) as image:
            if image.format not in {"JPEG", "PNG", "WEBP"}:
                raise ValidationError("Use a JPEG, PNG, or WebP image.")
            if image.width * image.height > 40_000_000:
                raise ValidationError("Image dimensions are too large.")
            image.verify()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ValidationError("Choose a valid image file.") from exc
    finally:
        if isinstance(upload, FieldFile):
            file = upload.file
            if isinstance(file, UploadedFile):
                file.seek(0)
            else:
                upload.close()
        else:
            upload.seek(0)


def validate_audio_upload(upload):
    if upload.size > 25 * 1024 * 1024:
        raise ValidationError("Audio files must be 25 MB or smaller.")
    suffix = PurePosixPath(upload.name).suffix.lower()
    if suffix not in {".mp3", ".wav", ".ogg", ".m4a", ".webm"}:
        raise ValidationError("Use an MP3, WAV, OGG, M4A, or WebM audio file.")


def validate_attachment_upload(upload):
    if upload.size > 10 * 1024 * 1024:
        raise ValidationError("Attachments must be 10 MB or smaller.")
    suffix = PurePosixPath(upload.name).suffix.lower()
    if suffix not in {".pdf", ".txt", ".docx", ".jpg", ".jpeg", ".png", ".webp"}:
        raise ValidationError("Use a PDF, TXT, DOCX, JPEG, PNG, or WebP attachment.")


def profile_avatar_path(instance, filename):
    suffix = PurePosixPath(filename).suffix.lower()
    return f"users/{instance.user_id}/avatars/{uuid4().hex}{suffix}"


def diary_attachment_path(instance, filename):
    return private_upload_path(instance, filename, "attachments")


def memory_image_path(instance, filename):
    return private_upload_path(instance, filename, "memories")


def voice_note_path(instance, filename):
    return private_upload_path(instance, filename, "voice")


class UserProfile(models.Model):
    class Theme(models.TextChoices):
        LIGHT = "light", "Light"
        DARK = "dark", "Dark"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="diary_profile")
    display_name = models.CharField(max_length=80, blank=True)
    avatar = models.ImageField(upload_to=profile_avatar_path, blank=True, validators=[validate_image_upload])
    theme = models.CharField(max_length=10, choices=Theme.choices, default=Theme.LIGHT)
    timezone_name = models.CharField(max_length=64, default="Asia/Kolkata")
    private_pin_hash = models.CharField(max_length=128, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def greeting_name(self):
        return self.display_name or self.user.first_name or self.user.username

    def __str__(self):
        return f"Profile for {self.user.username}"


class UserOwnedModel(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="%(class)s_records",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Mood(UserOwnedModel):
    class Feeling(models.TextChoices):
        HAPPY = "happy", "Happy"
        SAD = "sad", "Sad"
        EXCITED = "excited", "Excited"
        CALM = "calm", "Calm"
        GRATEFUL = "grateful", "Grateful"
        ANXIOUS = "anxious", "Anxious"
        TIRED = "tired", "Tired"
        LOVED = "loved", "Loved"
        ANGRY = "angry", "Angry"
        CONFUSED = "confused", "Confused"

    feeling = models.CharField(max_length=12, choices=Feeling.choices)
    logged_for = models.DateField(default=timezone.localdate)
    notes = models.TextField(blank=True, max_length=1000)

    class Meta:
        ordering = ["-logged_for", "-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["owner", "logged_for"], name="unique_daily_mood_per_user"),
        ]

    def __str__(self):
        return f"{self.get_feeling_display()} · {self.logged_for}"


class DiaryEntry(UserOwnedModel):
    class Category(models.TextChoices):
        PERSONAL = "personal", "Personal"
        WORK = "work", "Work"
        FAMILY = "family", "Family"
        TRAVEL = "travel", "Travel"
        HEALTH = "health", "Health"
        REFLECTION = "reflection", "Reflection"
        OTHER = "other", "Other"

    title = models.CharField(max_length=180)
    content = models.TextField(blank=True)
    entry_date = models.DateField(default=timezone.localdate)
    mood = models.ForeignKey(Mood, on_delete=models.SET_NULL, null=True, blank=True, related_name="entries")
    category = models.CharField(max_length=16, choices=Category.choices, default=Category.PERSONAL)
    tags = models.JSONField(default=list, blank=True)
    location = models.CharField(max_length=120, blank=True)
    weather = models.CharField(max_length=60, blank=True)
    is_favorite = models.BooleanField(default=False)
    is_archived = models.BooleanField(default=False)
    is_private = models.BooleanField(default=True)
    locked_until = models.DateTimeField(null=True, blank=True)
    attachment = models.FileField(
        upload_to=diary_attachment_path,
        blank=True,
        validators=[FileExtensionValidator(["pdf", "txt", "docx", "jpg", "jpeg", "png", "webp"]), validate_attachment_upload],
    )

    class Meta:
        ordering = ["-entry_date", "-created_at"]
        indexes = [
            models.Index(fields=["owner", "entry_date"]),
            models.Index(fields=["owner", "is_archived", "entry_date"]),
        ]

    @property
    def is_time_locked(self):
        return bool(self.locked_until and self.locked_until > timezone.now())

    @property
    def word_count(self):
        return len(self.content.split())

    def __str__(self):
        return self.title


class DiaryDraft(models.Model):
    owner = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="diary_draft")
    title = models.CharField(max_length=180, blank=True)
    content = models.TextField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)


class Album(UserOwnedModel):
    name = models.CharField(max_length=80)
    description = models.CharField(max_length=240, blank=True)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["owner", "name"], name="unique_album_name_per_user")]

    def __str__(self):
        return self.name


class Memory(UserOwnedModel):
    caption = models.CharField(max_length=160)
    description = models.TextField(blank=True, max_length=1500)
    image = models.ImageField(upload_to=memory_image_path, blank=True, validators=[validate_image_upload])
    memory_date = models.DateField(default=timezone.localdate)
    album = models.ForeignKey(Album, on_delete=models.SET_NULL, null=True, blank=True, related_name="memories")
    entry = models.ForeignKey(DiaryEntry, on_delete=models.SET_NULL, null=True, blank=True, related_name="memories")
    is_favorite = models.BooleanField(default=False)
    locked_until = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-memory_date", "-created_at"]
        indexes = [models.Index(fields=["owner", "memory_date"])]

    @property
    def is_time_locked(self):
        return bool(self.locked_until and self.locked_until > timezone.now())

    def __str__(self):
        return self.caption


class QuickNote(UserOwnedModel):
    class Color(models.TextChoices):
        CREAM = "cream", "Cream"
        LAVENDER = "lavender", "Lavender"
        SAGE = "sage", "Sage"

    title = models.CharField(max_length=120)
    content = models.TextField(max_length=3000)
    color = models.CharField(max_length=12, choices=Color.choices, default=Color.CREAM)
    is_pinned = models.BooleanField(default=False)

    class Meta:
        ordering = ["-is_pinned", "-updated_at"]

    def __str__(self):
        return self.title


class Goal(UserOwnedModel):
    class Cadence(models.TextChoices):
        DAILY = "daily", "Daily"
        WEEKLY = "weekly", "Weekly"
        MONTHLY = "monthly", "Monthly"
        ONCE = "once", "One-time"

    class Status(models.TextChoices):
        ACTIVE = "active", "In progress"
        COMPLETED = "completed", "Completed"
        PAUSED = "paused", "Paused"

    title = models.CharField(max_length=140)
    description = models.TextField(blank=True, max_length=1000)
    cadence = models.CharField(max_length=10, choices=Cadence.choices, default=Cadence.WEEKLY)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE)
    target_date = models.DateField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["status", "target_date", "-created_at"]

    def __str__(self):
        return self.title


class Habit(UserOwnedModel):
    class Frequency(models.TextChoices):
        DAILY = "daily", "Daily"
        WEEKLY = "weekly", "Weekly"
        MONTHLY = "monthly", "Monthly"

    name = models.CharField(max_length=100)
    description = models.CharField(max_length=300, blank=True)
    frequency = models.CharField(max_length=10, choices=Frequency.choices, default=Frequency.DAILY)
    target_per_period = models.PositiveSmallIntegerField(default=1)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.name


class HabitCheckIn(UserOwnedModel):
    habit = models.ForeignKey(Habit, on_delete=models.CASCADE, related_name="check_ins")
    checked_on = models.DateField(default=timezone.localdate)
    note = models.CharField(max_length=240, blank=True)

    class Meta:
        ordering = ["-checked_on"]
        constraints = [
            models.UniqueConstraint(fields=["owner", "habit", "checked_on"], name="unique_habit_checkin_per_day"),
        ]

    def __str__(self):
        return f"{self.habit.name} · {self.checked_on}"


class ImportantEvent(UserOwnedModel):
    class Category(models.TextChoices):
        BIRTHDAY = "birthday", "Birthday"
        ANNIVERSARY = "anniversary", "Anniversary"
        MILESTONE = "milestone", "Achievement"
        OTHER = "other", "Other"

    title = models.CharField(max_length=140)
    description = models.CharField(max_length=500, blank=True)
    event_date = models.DateField()
    category = models.CharField(max_length=14, choices=Category.choices, default=Category.OTHER)
    repeats_yearly = models.BooleanField(default=False)

    class Meta:
        ordering = ["event_date", "title"]

    def __str__(self):
        return self.title


class DreamEntry(UserOwnedModel):
    title = models.CharField(max_length=140)
    description = models.TextField(max_length=4000)
    dreamed_on = models.DateField(default=timezone.localdate)
    tags = models.JSONField(default=list, blank=True)
    is_favorite = models.BooleanField(default=False)

    class Meta:
        ordering = ["-dreamed_on", "-created_at"]

    def __str__(self):
        return self.title


class GratitudeEntry(UserOwnedModel):
    logged_for = models.DateField(default=timezone.localdate)
    item_one = models.CharField(max_length=240)
    item_two = models.CharField(max_length=240)
    item_three = models.CharField(max_length=240)
    reflection = models.TextField(blank=True, max_length=1000)

    class Meta:
        ordering = ["-logged_for"]
        constraints = [
            models.UniqueConstraint(fields=["owner", "logged_for"], name="unique_daily_gratitude_per_user"),
        ]

    def __str__(self):
        return f"Gratitude · {self.logged_for}"


class ReflectionEntry(UserOwnedModel):
    class Period(models.TextChoices):
        DAILY = "daily", "Daily"
        WEEKLY = "weekly", "Weekly"

    period = models.CharField(max_length=8, choices=Period.choices, default=Period.DAILY)
    reflected_for = models.DateField(default=timezone.localdate)
    prompt = models.CharField(max_length=240)
    answer = models.TextField(max_length=5000)

    class Meta:
        ordering = ["-reflected_for", "-created_at"]

    def __str__(self):
        return f"{self.get_period_display()} reflection · {self.reflected_for}"


class FutureLetter(UserOwnedModel):
    title = models.CharField(max_length=140)
    body = models.TextField(max_length=10_000)
    unlock_at = models.DateTimeField()
    opened_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["unlock_at"]

    @property
    def is_sealed(self):
        return self.unlock_at > timezone.now()

    def __str__(self):
        return self.title


class BucketListItem(UserOwnedModel):
    class Category(models.TextChoices):
        TRAVEL = "travel", "Travel"
        LEARNING = "learning", "Learning"
        EXPERIENCE = "experience", "Experience"
        PERSONAL = "personal", "Personal"
        OTHER = "other", "Other"

    title = models.CharField(max_length=160)
    description = models.TextField(blank=True, max_length=1000)
    category = models.CharField(max_length=14, choices=Category.choices, default=Category.EXPERIENCE)
    is_completed = models.BooleanField(default=False)
    completed_at = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ["is_completed", "-created_at"]

    def __str__(self):
        return self.title


class VoiceNote(UserOwnedModel):
    title = models.CharField(max_length=140)
    audio = models.FileField(upload_to=voice_note_path, blank=True, validators=[validate_audio_upload])
    entry = models.ForeignKey(DiaryEntry, on_delete=models.SET_NULL, null=True, blank=True, related_name="voice_notes")
    recorded_at = models.DateTimeField(default=timezone.now)

    def __str__(self):
        return self.title
