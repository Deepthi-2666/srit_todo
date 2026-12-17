import json

from django.test import TestCase
from django.urls import reverse

from .models import Category, Task


class CategoryWorkflowTests(TestCase):
    def test_create_category_and_reject_case_insensitive_duplicate(self):
        response = self.client.post(
            reverse("categories:list"),
            {"name": "  Work  "},
            follow=True,
        )
        self.assertEqual(response.status_code, 200)
        self.assertTrue(Category.objects.filter(name="Work").exists())
        self.assertContains(response, "Category added successfully.")

        response = self.client.post(
            reverse("categories:list"),
            {"name": "work"},
            follow=True,
        )
        self.assertEqual(Category.objects.count(), 1)
        self.assertContains(response, "Category already exists.")

    def test_category_name_is_required_and_length_limited(self):
        response = self.client.post(reverse("categories:list"), {"name": "  "})
        self.assertRedirects(response, reverse("categories:list"))
        self.assertEqual(Category.objects.count(), 0)
        response = self.client.post(
            reverse("categories:list"), {"name": "x" * 101}
        )
        self.assertRedirects(response, reverse("categories:list"))
        self.assertEqual(Category.objects.count(), 0)

    def test_task_creation_assignment_filter_and_category_detail(self):
        category = Category.objects.create(name="Study")
        response = self.client.post(reverse("task_list"), {
            "title": "Read a chapter",
            "category": str(category.pk),
            "status": Task.Status.DONE,
            "priority": Task.Priority.HIGH,
            "due_date": "",
        })
        self.assertRedirects(response, reverse("task_list"))
        task = Task.objects.get(title="Read a chapter")
        self.assertEqual(task.category, category)

        response = self.client.get(reverse("categories:list"))
        self.assertContains(response, "1 task")
        response = self.client.get(reverse("categories:detail", args=[category.pk]))
        self.assertContains(response, task.title)
        self.assertEqual(response.context["total_count"], 1)
        self.assertEqual(response.context["completed_count"], 1)

        response = self.client.get(reverse("task_list"), {"category": category.pk})
        self.assertContains(response, task.title)
        response = self.client.get(reverse("task_list"), {"category": 9999})
        self.assertNotContains(response, task.title)

    def test_task_update_can_change_or_clear_category(self):
        first = Category.objects.create(name="Work")
        second = Category.objects.create(name="Home")
        task = Task.objects.create(title="Organize", category=first)
        data = {
            "title": task.title,
            "description": "",
            "status": Task.Status.TODO,
            "priority": Task.Priority.MEDIUM,
            "due_date": "",
            "category": str(second.pk),
        }

        response = self.client.put(
            reverse("task_detail", args=[task.pk]),
            data=json.dumps(data),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["category"], {"id": second.pk, "name": "Home"})
        task.refresh_from_db()
        self.assertEqual(task.category, second)

        data["category"] = ""
        response = self.client.put(
            reverse("task_detail", args=[task.pk]),
            data=json.dumps(data),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        task.refresh_from_db()
        self.assertIsNone(task.category)

    def test_task_edit_form_updates_category(self):
        first = Category.objects.create(name="Work")
        second = Category.objects.create(name="Home")
        task = Task.objects.create(title="Tidy desk", category=first)
        response = self.client.get(reverse("task_list"))
        self.assertContains(response, "Home")
        response = self.client.post(reverse("task_detail", args=[task.pk]), {
            "_method": "PUT",
            "title": task.title,
            "description": "",
            "status": Task.Status.TODO,
            "priority": Task.Priority.MEDIUM,
            "due_date": "",
            "category": str(second.pk),
        })
        self.assertRedirects(response, reverse("task_list"))
        task.refresh_from_db()
        self.assertEqual(task.category, second)

    def test_invalid_category_is_rejected_on_task_create_and_update(self):
        response = self.client.post(reverse("task_list"), {
            "title": "Invalid category",
            "category": "not-a-number",
            "status": Task.Status.TODO,
            "priority": Task.Priority.MEDIUM,
            "due_date": "",
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Task.objects.count(), 0)
        self.assertContains(response, "Choose a valid category.")

        task = Task.objects.create(title="Existing task")
        response = self.client.put(
            reverse("task_detail", args=[task.pk]),
            data=json.dumps({
                "title": task.title,
                "description": "",
                "status": Task.Status.TODO,
                "priority": Task.Priority.MEDIUM,
                "due_date": "",
                "category": "does-not-exist",
            }),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("category", response.json()["errors"])
