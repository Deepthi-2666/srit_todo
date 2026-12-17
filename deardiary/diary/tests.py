import json
import tempfile
from datetime import timedelta
from io import BytesIO

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from PIL import Image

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


class DearDiaryWorkflowTests(TestCase):
    def setUp(self):
        self.media_directory = tempfile.TemporaryDirectory()
        self.media_override = override_settings(MEDIA_ROOT=self.media_directory.name)
        self.media_override.enable()
        self.addCleanup(self.media_override.disable)
        self.addCleanup(self.media_directory.cleanup)
        user_model = get_user_model()
        self.user = user_model.objects.create_user(
            username="writer", email="writer@example.com", password="StrongTestPass123!"
        )
        self.other_user = user_model.objects.create_user(
            username="another-writer", email="another@example.com", password="StrongTestPass123!"
        )
        self.client.force_login(self.user)

    def test_registration_creates_profile_and_authenticates(self):
        self.client.logout()
        response = self.client.post(reverse("register"), {
            "username": "new-writer",
            "first_name": "New",
            "email": "new@example.com",
            "password1": "StrongTestPass123!",
            "password2": "StrongTestPass123!",
        })

        self.assertRedirects(response, reverse("dashboard"))
        user = get_user_model().objects.get(username="new-writer")
        self.assertTrue(user.check_password("StrongTestPass123!"))
        self.assertEqual(user.diary_profile.display_name, "New")

    def test_entry_create_sanitizes_content_and_owner_scopes_detail(self):
        response = self.client.post(reverse("entry_new"), {
            "title": "A private page",
            "content": "<p>Today was lovely.</p><script>alert(1)</script>",
            "entry_date": timezone.localdate().isoformat(),
            "category": DiaryEntry.Category.PERSONAL,
            "tags_input": "home, little things",
        })

        self.assertEqual(response.status_code, 302)
        entry = DiaryEntry.objects.get(owner=self.user, title="A private page")
        self.assertIn("Today was lovely.", entry.content)
        self.assertNotIn("<script>", entry.content)
        self.client.force_login(self.other_user)
        self.assertEqual(self.client.get(reverse("entry_detail", args=[entry.pk])).status_code, 404)
        self.assertEqual(self.client.post(reverse("entry_delete", args=[entry.pk])).status_code, 404)

    def test_diary_entry_update_and_delete(self):
        entry = DiaryEntry.objects.create(owner=self.user, title="Before")
        response = self.client.post(reverse("entry_edit", args=[entry.pk]), {
            "title": "After",
            "content": "Updated words.",
            "entry_date": timezone.localdate().isoformat(),
            "category": DiaryEntry.Category.PERSONAL,
            "tags_input": "",
        })
        self.assertEqual(response.status_code, 302)
        self.assertEqual(DiaryEntry.objects.get(pk=entry.pk).title, "After")
        self.assertEqual(self.client.post(reverse("entry_delete", args=[entry.pk])).status_code, 302)
        self.assertFalse(DiaryEntry.objects.filter(pk=entry.pk).exists())

    def test_pin_protects_private_entry_and_toggle_action(self):
        profile, _ = UserProfile.objects.get_or_create(user=self.user)
        profile.private_pin_hash = make_password("123456")
        profile.save(update_fields=["private_pin_hash"])
        entry = DiaryEntry.objects.create(owner=self.user, title="Private", content="secret")

        self.assertRedirects(
            self.client.get(reverse("entry_detail", args=[entry.pk])),
            reverse("private_unlock"),
        )
        response = self.client.post(reverse("entry_toggle", args=[entry.pk]), {"field": "is_favorite"})
        self.assertEqual(response.status_code, 403)
        self.assertFalse(DiaryEntry.objects.get(pk=entry.pk).is_favorite)

    def test_autosave_is_owner_scoped_and_sanitizes_rich_text(self):
        response = self.client.post(
            reverse("save_draft"),
            data=json.dumps({"title": "Draft", "content": "<p>safe</p><script>bad()</script>"}),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        draft = DiaryDraft.objects.get(owner=self.user)
        self.assertIn("<p>safe</p>", draft.content)
        self.assertNotIn("<script>", draft.content)
        self.client.force_login(self.other_user)
        self.assertFalse(DiaryDraft.objects.filter(owner=self.other_user).exists())
        self.assertEqual(self.client.post(
            reverse("save_draft"),
            data=json.dumps({"title": "Mine", "content": "Only mine"}),
            content_type="application/json",
        ).status_code, 200)
        self.assertEqual(DiaryDraft.objects.count(), 2)

    def test_daily_mood_duplicate_is_reported_without_second_record(self):
        values = {
            "feeling": Mood.Feeling.CALM,
            "logged_for": timezone.localdate().isoformat(),
            "notes": "A quiet day.",
        }
        self.assertEqual(self.client.post(reverse("mood_new"), values).status_code, 302)
        response = self.client.post(reverse("mood_new"), values)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Mood.objects.filter(owner=self.user).count(), 1)
        self.assertIn("already exists", response.content.decode())
        mood = Mood.objects.get(owner=self.user)
        response = self.client.post(reverse("mood_edit", args=[mood.pk]), {
            "feeling": Mood.Feeling.GRATEFUL,
            "logged_for": timezone.localdate().isoformat(),
            "notes": "A changed check-in.",
        })
        self.assertEqual(response.status_code, 302)
        self.assertEqual(Mood.objects.get(pk=mood.pk).feeling, Mood.Feeling.GRATEFUL)
        self.assertEqual(self.client.post(reverse("mood_delete", args=[mood.pk])).status_code, 302)
        self.assertFalse(Mood.objects.filter(pk=mood.pk).exists())

    def test_all_organizer_modules_support_create_read_update_delete(self):
        today = timezone.localdate().isoformat()
        future = (timezone.now() + timedelta(days=30)).strftime("%Y-%m-%dT%H:%M")
        habit = Habit.objects.create(owner=self.user, name="Walk")
        module_cases = [
            ("quick-notes", QuickNote, {"title": "Note", "content": "A thought", "color": "cream"}, {"title": "Updated note"}),
            ("reflections", ReflectionEntry, {"period": "daily", "reflected_for": today, "prompt": "What mattered?", "answer": "Being here."}, {"prompt": "What felt good?"}),
            ("goals", Goal, {"title": "Read", "description": "A little each day", "cadence": "daily", "status": "active", "target_date": ""}, {"title": "Read together"}),
            ("habits", Habit, {"name": "Stretch", "description": "A few minutes", "frequency": "daily", "target_per_period": "1", "is_active": "on"}, {"name": "Stretch gently"}),
            ("habit-checkins", HabitCheckIn, {"habit": str(habit.pk), "checked_on": today, "note": "Done"}, {"note": "Done today"}),
            ("important-dates", ImportantEvent, {"title": "A birthday", "description": "Celebrate", "event_date": today, "category": "birthday"}, {"title": "A lovely birthday"}),
            ("dreams", DreamEntry, {"title": "Flying", "description": "Above the clouds", "dreamed_on": today, "tags_input": "sky"}, {"title": "Flying high"}),
            ("gratitude", GratitudeEntry, {"logged_for": today, "item_one": "Tea", "item_two": "Friends", "item_three": "Sunlight", "reflection": "A good day"}, {"item_one": "Warm tea"}),
            ("future-letters", FutureLetter, {"title": "Dear future me", "body": "Keep going.", "unlock_at": future}, {"title": "A note for later"}),
            ("bucket-list", BucketListItem, {"title": "See the sea", "description": "Take a quiet trip", "category": "travel"}, {"title": "See the ocean"}),
            ("albums", Album, {"name": "Summer", "description": "Sunny days"}, {"name": "Summer memories"}),
        ]
        for module, model, create_data, update_data in module_cases:
            with self.subTest(module=module):
                create_response = self.client.post(reverse("module_create", args=[module]), create_data)
                self.assertEqual(create_response.status_code, 302)
                item = model.objects.filter(owner=self.user).order_by("-created_at").first()
                self.assertEqual(self.client.get(reverse("module_list", args=[module])).status_code, 200)
                update_response = self.client.post(
                    reverse("module_edit", args=[module, item.pk]), {**create_data, **update_data}
                )
                self.assertEqual(update_response.status_code, 302)
                self.assertEqual(self.client.post(reverse("module_delete", args=[module, item.pk])).status_code, 302)
                self.assertFalse(model.objects.filter(pk=item.pk).exists())

    def test_memory_upload_is_private_to_its_owner(self):
        image_bytes = BytesIO()
        Image.new("RGB", (2, 2), color="purple").save(image_bytes, format="PNG")
        image = SimpleUploadedFile("memory.png", image_bytes.getvalue(), content_type="image/png")
        response = self.client.post(reverse("memory_new"), {
            "caption": "A small memory",
            "description": "A private photo.",
            "memory_date": timezone.localdate().isoformat(),
            "image": image,
        })
        self.assertEqual(response.status_code, 302)
        memory = Memory.objects.get(owner=self.user)
        self.client.force_login(self.other_user)
        self.assertEqual(
            self.client.get(reverse("protected_media", args=["memory", memory.pk])).status_code,
            404,
        )
        self.client.force_login(self.user)
        self.assertEqual(self.client.post(reverse("memory_edit", args=[memory.pk]), {
            "caption": "Updated memory",
            "description": "A private photo.",
            "memory_date": timezone.localdate().isoformat(),
            "album": "",
            "entry": "",
        }).status_code, 302)
        self.assertEqual(Memory.objects.get(pk=memory.pk).caption, "Updated memory")
        self.assertEqual(self.client.post(reverse("memory_delete", args=[memory.pk])).status_code, 302)
        self.assertFalse(Memory.objects.filter(pk=memory.pk).exists())

    def test_memories_linked_to_sealed_entries_stay_hidden(self):
        image_bytes = BytesIO()
        Image.new("RGB", (2, 2), color="purple").save(image_bytes, format="PNG")
        entry = DiaryEntry.objects.create(
            owner=self.user,
            title="A sealed page",
            locked_until=timezone.now() + timedelta(days=1),
        )
        memory = Memory.objects.create(
            owner=self.user,
            caption="A hidden photo",
            entry=entry,
            image=SimpleUploadedFile("hidden.png", image_bytes.getvalue(), content_type="image/png"),
        )

        response = self.client.get(reverse("memory_list"))
        self.assertNotContains(response, "A hidden photo")
        self.assertEqual(
            self.client.get(reverse("protected_media", args=["memory", memory.pk])).status_code,
            404,
        )

    def test_voice_notes_support_crud_and_protected_playback(self):
        audio = SimpleUploadedFile("voice.webm", b"test audio data", content_type="audio/webm")
        response = self.client.post(reverse("module_create", args=["voice-notes"]), {
            "title": "A voice note",
            "audio": audio,
            "entry": "",
            "recorded_at": timezone.localtime().strftime("%Y-%m-%dT%H:%M"),
        })
        self.assertEqual(response.status_code, 302)
        voice_note = VoiceNote.objects.get(owner=self.user)
        media_response = self.client.get(reverse("protected_media", args=["voice", voice_note.pk]))
        self.assertEqual(media_response.status_code, 200)
        b"".join(media_response.streaming_content)
        media_response.close()
        self.assertEqual(self.client.post(
            reverse("module_edit", args=["voice-notes", voice_note.pk]),
            {"title": "Updated voice note", "entry": "", "recorded_at": timezone.localtime().strftime("%Y-%m-%dT%H:%M")},
        ).status_code, 302)
        self.assertEqual(self.client.post(
            reverse("module_delete", args=["voice-notes", voice_note.pk])
        ).status_code, 302)
        self.assertFalse(VoiceNote.objects.filter(pk=voice_note.pk).exists())

    def test_primary_pages_render_for_an_authenticated_user(self):
        for name in (
            "dashboard", "diary_list", "memory_list", "mood_tracker", "calendar",
            "timeline", "recap", "private_space", "settings", "backup_restore",
        ):
            with self.subTest(page=name):
                self.assertEqual(self.client.get(reverse(name)).status_code, 200)

    def test_global_search_matches_tags_but_keeps_other_users_data_hidden(self):
        private_match = DiaryEntry.objects.create(
            owner=self.user, title="Saved moment", content="A gentle day.", tags=["stargazing"]
        )
        DiaryEntry.objects.create(
            owner=self.other_user, title="Another story", content="A different day.", tags=["stargazing"]
        )

        response = self.client.get(reverse("global_search"), {"q": "stargazing"})
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Saved moment")
        self.assertNotContains(response, "Another story")
        self.assertEqual(response.context["page_obj"].paginator.count, 1)

    def test_backup_restore_maps_records_to_the_importing_user(self):
        mood = Mood.objects.create(owner=self.user, feeling=Mood.Feeling.GRATEFUL)
        DiaryEntry.objects.create(
            owner=self.user, title="Backup page", content="Keeps its mood", mood=mood
        )
        backup = self.client.get(reverse("backup_export")).json()
        self.client.force_login(self.other_user)
        upload = SimpleUploadedFile(
            "backup.json", json.dumps(backup).encode("utf-8"), content_type="application/json"
        )
        response = self.client.post(reverse("backup_restore"), {"backup_file": upload})

        self.assertEqual(response.status_code, 302)
        restored = DiaryEntry.objects.get(owner=self.other_user, title="Backup page")
        self.assertEqual(restored.mood.owner, self.other_user)

    def test_sealed_future_letter_cannot_be_read_or_edited_early(self):
        letter = FutureLetter.objects.create(
            owner=self.user,
            title="A secret for later",
            body="Wait until then.",
            unlock_at=timezone.now() + timedelta(days=1),
        )

        response = self.client.get(reverse("module_edit", args=["future-letters", letter.pk]), follow=True)
        self.assertRedirects(response, reverse("module_list", args=["future-letters"]))
        self.assertNotContains(response, "A secret for later")
        self.assertNotContains(response, "Wait until then.")


class AuthenticationViewTests(TestCase):
    def test_login_page_and_password_reset_page_render(self):
        self.assertEqual(self.client.get(reverse("login")).status_code, 200)
        self.assertEqual(self.client.get(reverse("password_reset")).status_code, 200)
