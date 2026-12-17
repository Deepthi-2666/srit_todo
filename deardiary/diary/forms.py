import bleach
from django import forms
from django.contrib.auth import get_user_model
from django.contrib.auth.forms import UserCreationForm
from django.db.models import Q
from django.utils import timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from .models import (
    Album,
    BucketListItem,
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


FIELD_STYLE = {"class": "form-control"}
ALLOWED_RICH_TEXT = ["p", "br", "strong", "em", "u", "h2", "h3", "ul", "ol", "li", "blockquote", "a"]


class RegistrationForm(UserCreationForm):
    email = forms.EmailField(max_length=254)
    first_name = forms.CharField(max_length=150, required=False, label="Name")

    class Meta(UserCreationForm.Meta):
        model = get_user_model()
        fields = ("username", "first_name", "email")
        widgets = {
            "username": forms.TextInput(attrs=FIELD_STYLE),
            "first_name": forms.TextInput(attrs=FIELD_STYLE),
            "email": forms.EmailInput(attrs=FIELD_STYLE),
        }

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        if get_user_model().objects.filter(email__iexact=email).exists():
            raise forms.ValidationError("An account already uses this email address.")
        return email

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.widget.attrs.setdefault("class", "form-control")


class DiaryEntryForm(forms.ModelForm):
    tags_input = forms.CharField(
        required=False,
        label="Tags",
        help_text="Separate tags with commas.",
        widget=forms.TextInput(attrs={**FIELD_STYLE, "placeholder": "moments, travel, family"}),
    )

    class Meta:
        model = DiaryEntry
        fields = (
            "title", "content", "entry_date", "mood", "category", "location", "weather",
            "is_favorite", "is_archived", "is_private", "locked_until", "attachment",
        )
        widgets = {
            "title": forms.TextInput(attrs={**FIELD_STYLE, "maxlength": 180, "placeholder": "A title for this moment"}),
            "content": forms.Textarea(attrs={"class": "form-control rich-content", "rows": 14}),
            "entry_date": forms.DateInput(attrs={**FIELD_STYLE, "type": "date"}),
            "mood": forms.Select(attrs=FIELD_STYLE),
            "category": forms.Select(attrs=FIELD_STYLE),
            "location": forms.TextInput(attrs={**FIELD_STYLE, "placeholder": "Where were you?"}),
            "weather": forms.TextInput(attrs={**FIELD_STYLE, "placeholder": "A little detail about the day"}),
            "locked_until": forms.DateTimeInput(attrs={**FIELD_STYLE, "type": "datetime-local"}),
            "attachment": forms.ClearableFileInput(attrs={**FIELD_STYLE, "accept": ".pdf,.txt,.docx,.jpg,.jpeg,.png,.webp"}),
        }

    def __init__(self, *args, user=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.user = user
        self.fields["mood"].queryset = Mood.objects.filter(owner=user) if user else Mood.objects.none()
        self.fields["content"].required = False
        self.fields["is_private"].label = "Keep this entry private (visible only to you)"
        if self.instance and self.instance.pk:
            self.initial["tags_input"] = ", ".join(self.instance.tags or [])

    def clean_content(self):
        content = self.cleaned_data.get("content", "")
        return bleach.clean(
            content,
            tags=ALLOWED_RICH_TEXT,
            attributes={"a": ["href", "title"]},
            protocols=["http", "https", "mailto"],
            strip=True,
        )

    def clean_tags_input(self):
        raw = self.cleaned_data.get("tags_input", "")
        tags = list(dict.fromkeys(tag.strip()[:32] for tag in raw.split(",") if tag.strip()))
        if len(tags) > 12:
            raise forms.ValidationError("Use no more than 12 tags.")
        return tags

    def save(self, commit=True):
        entry = super().save(commit=False)
        entry.tags = self.cleaned_data["tags_input"]
        if commit:
            entry.save()
            self.save_m2m()
        return entry


class MoodForm(forms.ModelForm):
    class Meta:
        model = Mood
        fields = ("feeling", "logged_for", "notes")
        widgets = {
            "feeling": forms.Select(attrs=FIELD_STYLE),
            "logged_for": forms.DateInput(attrs={**FIELD_STYLE, "type": "date"}),
            "notes": forms.Textarea(attrs={**FIELD_STYLE, "rows": 3, "maxlength": 1000, "placeholder": "Anything you want to note about today? (optional)"}),
        }


class AlbumForm(forms.ModelForm):
    class Meta:
        model = Album
        fields = ("name", "description")
        widgets = {"name": forms.TextInput(attrs=FIELD_STYLE), "description": forms.TextInput(attrs=FIELD_STYLE)}


class MemoryForm(forms.ModelForm):
    class Meta:
        model = Memory
        fields = ("caption", "description", "image", "memory_date", "album", "entry", "is_favorite", "locked_until")
        widgets = {
            "caption": forms.TextInput(attrs=FIELD_STYLE),
            "description": forms.Textarea(attrs={**FIELD_STYLE, "rows": 3}),
            "image": forms.ClearableFileInput(attrs={**FIELD_STYLE, "accept": "image/jpeg,image/png,image/webp"}),
            "memory_date": forms.DateInput(attrs={**FIELD_STYLE, "type": "date"}),
            "album": forms.Select(attrs=FIELD_STYLE),
            "entry": forms.Select(attrs=FIELD_STYLE),
            "locked_until": forms.DateTimeInput(attrs={**FIELD_STYLE, "type": "datetime-local"}),
        }

    def __init__(self, *args, user=None, private_unlocked=True, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["album"].queryset = Album.objects.filter(owner=user) if user else Album.objects.none()
        entries = DiaryEntry.objects.filter(owner=user) if user else DiaryEntry.objects.none()
        entries = entries.filter(Q(locked_until__isnull=True) | Q(locked_until__lte=timezone.now()))
        if not private_unlocked:
            entries = entries.filter(is_private=False)
        self.fields["entry"].queryset = entries

    def clean_image(self):
        image = self.cleaned_data.get("image")
        if not image and not self.instance.pk:
            raise forms.ValidationError("Choose a photo for this memory.")
        return image


class QuickNoteForm(forms.ModelForm):
    class Meta:
        model = QuickNote
        fields = ("title", "content", "color", "is_pinned")
        widgets = {"title": forms.TextInput(attrs=FIELD_STYLE), "content": forms.Textarea(attrs={**FIELD_STYLE, "rows": 5}), "color": forms.Select(attrs=FIELD_STYLE)}


class GoalForm(forms.ModelForm):
    class Meta:
        model = Goal
        fields = ("title", "description", "cadence", "status", "target_date")
        widgets = {"title": forms.TextInput(attrs=FIELD_STYLE), "description": forms.Textarea(attrs={**FIELD_STYLE, "rows": 4}), "cadence": forms.Select(attrs=FIELD_STYLE), "status": forms.Select(attrs=FIELD_STYLE), "target_date": forms.DateInput(attrs={**FIELD_STYLE, "type": "date"})}


class HabitForm(forms.ModelForm):
    class Meta:
        model = Habit
        fields = ("name", "description", "frequency", "target_per_period", "is_active")
        widgets = {"name": forms.TextInput(attrs=FIELD_STYLE), "description": forms.TextInput(attrs=FIELD_STYLE), "frequency": forms.Select(attrs=FIELD_STYLE), "target_per_period": forms.NumberInput(attrs={**FIELD_STYLE, "min": 1, "max": 31})}


class HabitCheckInForm(forms.ModelForm):
    class Meta:
        model = HabitCheckIn
        fields = ("habit", "checked_on", "note")
        widgets = {"habit": forms.Select(attrs=FIELD_STYLE), "checked_on": forms.DateInput(attrs={**FIELD_STYLE, "type": "date"}), "note": forms.TextInput(attrs=FIELD_STYLE)}

    def __init__(self, *args, user=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["habit"].queryset = Habit.objects.filter(owner=user) if user else Habit.objects.none()


class ImportantEventForm(forms.ModelForm):
    class Meta:
        model = ImportantEvent
        fields = ("title", "description", "event_date", "category", "repeats_yearly")
        widgets = {"title": forms.TextInput(attrs=FIELD_STYLE), "description": forms.TextInput(attrs=FIELD_STYLE), "event_date": forms.DateInput(attrs={**FIELD_STYLE, "type": "date"}), "category": forms.Select(attrs=FIELD_STYLE)}


class DreamEntryForm(forms.ModelForm):
    tags_input = forms.CharField(required=False, label="Dream tags", widget=forms.TextInput(attrs={**FIELD_STYLE, "placeholder": "flying, ocean, home"}))

    class Meta:
        model = DreamEntry
        fields = ("title", "description", "dreamed_on", "is_favorite")
        widgets = {"title": forms.TextInput(attrs=FIELD_STYLE), "description": forms.Textarea(attrs={**FIELD_STYLE, "rows": 8}), "dreamed_on": forms.DateInput(attrs={**FIELD_STYLE, "type": "date"})}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance and self.instance.pk:
            self.initial["tags_input"] = ", ".join(self.instance.tags or [])

    def clean_tags_input(self):
        tags = list(dict.fromkeys(tag.strip()[:32] for tag in self.cleaned_data.get("tags_input", "").split(",") if tag.strip()))
        if len(tags) > 12:
            raise forms.ValidationError("Use no more than 12 tags.")
        return tags

    def save(self, commit=True):
        instance = super().save(commit=False)
        instance.tags = self.cleaned_data["tags_input"]
        if commit:
            instance.save()
        return instance


class GratitudeEntryForm(forms.ModelForm):
    class Meta:
        model = GratitudeEntry
        fields = ("logged_for", "item_one", "item_two", "item_three", "reflection")
        widgets = {"logged_for": forms.DateInput(attrs={**FIELD_STYLE, "type": "date"}), "item_one": forms.TextInput(attrs=FIELD_STYLE), "item_two": forms.TextInput(attrs=FIELD_STYLE), "item_three": forms.TextInput(attrs=FIELD_STYLE), "reflection": forms.Textarea(attrs={**FIELD_STYLE, "rows": 4})}


class ReflectionEntryForm(forms.ModelForm):
    class Meta:
        model = ReflectionEntry
        fields = ("period", "reflected_for", "prompt", "answer")
        widgets = {
            "period": forms.Select(attrs=FIELD_STYLE),
            "reflected_for": forms.DateInput(attrs={**FIELD_STYLE, "type": "date"}),
            "prompt": forms.TextInput(attrs={**FIELD_STYLE, "placeholder": "What felt meaningful today?"}),
            "answer": forms.Textarea(attrs={**FIELD_STYLE, "rows": 7}),
        }


class FutureLetterForm(forms.ModelForm):
    class Meta:
        model = FutureLetter
        fields = ("title", "body", "unlock_at")
        widgets = {"title": forms.TextInput(attrs=FIELD_STYLE), "body": forms.Textarea(attrs={**FIELD_STYLE, "rows": 10}), "unlock_at": forms.DateTimeInput(attrs={**FIELD_STYLE, "type": "datetime-local"})}

    def clean_unlock_at(self):
        value = self.cleaned_data["unlock_at"]
        if value and value <= timezone.now() and (
            not self.instance.pk or value != self.instance.unlock_at
        ):
            raise forms.ValidationError("Choose a date and time in the future.")
        return value


class BucketListItemForm(forms.ModelForm):
    class Meta:
        model = BucketListItem
        fields = ("title", "description", "category", "is_completed", "completed_at")
        widgets = {"title": forms.TextInput(attrs=FIELD_STYLE), "description": forms.Textarea(attrs={**FIELD_STYLE, "rows": 4}), "category": forms.Select(attrs=FIELD_STYLE), "completed_at": forms.DateInput(attrs={**FIELD_STYLE, "type": "date"})}


class VoiceNoteForm(forms.ModelForm):
    class Meta:
        model = VoiceNote
        fields = ("title", "audio", "entry", "recorded_at")
        widgets = {"title": forms.TextInput(attrs=FIELD_STYLE), "audio": forms.ClearableFileInput(attrs={**FIELD_STYLE, "accept": "audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/webm"}), "entry": forms.Select(attrs=FIELD_STYLE), "recorded_at": forms.DateTimeInput(attrs={**FIELD_STYLE, "type": "datetime-local"})}

    def __init__(self, *args, user=None, private_unlocked=True, **kwargs):
        super().__init__(*args, **kwargs)
        entries = DiaryEntry.objects.filter(owner=user) if user else DiaryEntry.objects.none()
        entries = entries.filter(Q(locked_until__isnull=True) | Q(locked_until__lte=timezone.now()))
        if not private_unlocked:
            entries = entries.filter(is_private=False)
        self.fields["entry"].queryset = entries

    def clean_audio(self):
        audio = self.cleaned_data.get("audio")
        if not audio and not self.instance.pk:
            raise forms.ValidationError("Choose an audio file or record a voice note.")
        return audio


class UserProfileForm(forms.ModelForm):
    email = forms.EmailField(max_length=254)

    class Meta:
        model = UserProfile
        fields = ("display_name", "timezone_name", "theme", "avatar")
        widgets = {"display_name": forms.TextInput(attrs=FIELD_STYLE), "timezone_name": forms.TextInput(attrs={**FIELD_STYLE, "placeholder": "Asia/Kolkata"}), "theme": forms.Select(attrs=FIELD_STYLE), "avatar": forms.ClearableFileInput(attrs={**FIELD_STYLE, "accept": "image/jpeg,image/png,image/webp"})}

    def __init__(self, *args, user=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.user = user
        if user:
            self.fields["email"].initial = user.email
        self.fields["email"].widget.attrs.update(FIELD_STYLE)

    def clean_email(self):
        email = self.cleaned_data["email"].strip().lower()
        if self.user and get_user_model().objects.exclude(pk=self.user.pk).filter(email__iexact=email).exists():
            raise forms.ValidationError("That email address is already in use.")
        return email

    def clean_timezone_name(self):
        value = self.cleaned_data["timezone_name"].strip()
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise forms.ValidationError("Enter a valid IANA timezone, such as Asia/Kolkata.") from exc
        return value


class PrivatePinForm(forms.Form):
    current_pin = forms.CharField(
        required=False,
        label="Current private PIN",
        widget=forms.PasswordInput(attrs={**FIELD_STYLE, "autocomplete": "current-password"}),
    )
    new_pin = forms.CharField(
        required=False,
        label="New PIN",
        min_length=6,
        max_length=12,
        widget=forms.PasswordInput(attrs={**FIELD_STYLE, "inputmode": "numeric", "autocomplete": "new-password", "placeholder": "6–12 digits"}),
    )
    confirm_pin = forms.CharField(
        required=False,
        label="Confirm new PIN",
        widget=forms.PasswordInput(attrs={**FIELD_STYLE, "inputmode": "numeric", "autocomplete": "new-password"}),
    )
    remove_pin = forms.BooleanField(required=False, label="Remove my private PIN")

    def __init__(self, *args, profile=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.profile = profile

    def clean(self):
        cleaned = super().clean()
        current_pin = cleaned.get("current_pin", "")
        new_pin = cleaned.get("new_pin", "")
        confirm_pin = cleaned.get("confirm_pin", "")
        if self.profile and self.profile.private_pin_hash and not current_pin:
            self.add_error("current_pin", "Enter your current PIN to change or remove it.")
        if self.profile and self.profile.private_pin_hash and current_pin:
            from django.contrib.auth.hashers import check_password

            if not check_password(current_pin, self.profile.private_pin_hash):
                self.add_error("current_pin", "That PIN did not match.")
        if new_pin and not new_pin.isdigit():
            self.add_error("new_pin", "Use digits only for your PIN.")
        if new_pin and new_pin != confirm_pin:
            self.add_error("confirm_pin", "The PINs do not match.")
        if not new_pin and confirm_pin:
            self.add_error("new_pin", "Enter a new PIN or leave both fields blank.")
        if cleaned.get("remove_pin") and new_pin:
            self.add_error("remove_pin", "Choose either a new PIN or removing the current PIN.")
        if not (new_pin or cleaned.get("remove_pin")):
            self.add_error("new_pin", "Enter a new PIN or choose to remove your PIN.")
        return cleaned


class BackupUploadForm(forms.Form):
    backup_file = forms.FileField(widget=forms.ClearableFileInput(attrs={**FIELD_STYLE, "accept": "application/json,.json"}))

    def clean_backup_file(self):
        upload = self.cleaned_data["backup_file"]
        if upload.size > 5 * 1024 * 1024:
            raise forms.ValidationError("Backup JSON files must be 5 MB or smaller.")
        return upload
