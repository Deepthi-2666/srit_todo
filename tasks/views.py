import json

from django import forms
from django.contrib import messages
from django.db import IntegrityError, transaction
from django.db.models import Count
from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render

from .models import Category, Task


def task_list(request):
    errors = []
    selected_category_id = request.GET.get("category", "")

    if request.method == "POST":
        title = request.POST.get("title", "").strip()
        name = request.POST.get("name", "").strip()
        description = request.POST.get("description", "").strip()
        status = request.POST.get("status", Task.Status.TODO)
        priority = request.POST.get("priority", Task.Priority.MEDIUM)
        due_date_input = request.POST.get("due_date", "").strip()
        category_id = request.POST.get("category", "").strip()
        category = None

        if not title:
            errors.append("Title is required.")
        elif len(title) > 200:
            errors.append("Title must be 200 characters or fewer.")

        if len(name) > 100:
            errors.append("Name must be 100 characters or fewer.")

        if status not in Task.Status.values:
            errors.append("Choose a valid status.")

        if priority not in Task.Priority.values:
            errors.append("Choose a valid priority.")

        if category_id:
            try:
                category = Category.objects.get(pk=category_id)
            except (Category.DoesNotExist, ValueError):
                errors.append("Choose a valid category.")

        try:
            due_date = forms.DateField(required=False).clean(due_date_input)
        except forms.ValidationError:
            errors.append("Enter a valid due date.")
            due_date = None

        if not errors:
            Task.objects.create(
                title=title,
                name=name,
                description=description,
                status=status,
                priority=priority,
                due_date=due_date,
                category=category,
            )
            messages.success(request, "Task created successfully.")
            return redirect("task_list")

    tasks = Task.objects.select_related("category").all()
    if selected_category_id:
        try:
            tasks = tasks.filter(category_id=int(selected_category_id))
        except ValueError:
            selected_category_id = ""

    return render(
        request,
        "tasks/task_list.html",
        {
            "tasks": tasks,
            "categories": Category.objects.annotate(total_tasks=Count("tasks")),
            "selected_category_id": selected_category_id,
            "errors": errors,
            "title_value": request.POST.get("title", ""),
            "name_value": request.POST.get("name", ""),
            "description_value": request.POST.get("description", ""),
            "due_date_value": request.POST.get("due_date", ""),
            "selected_category": request.POST.get("category", ""),
            "selected_status": request.POST.get("status", Task.Status.TODO),
            "selected_priority": request.POST.get(
                "priority",
                Task.Priority.MEDIUM,
            ),
            "status_choices": Task.Status.choices,
            "priority_choices": Task.Priority.choices,
        },
    )


def category_list(request):
    if request.method == "POST":
        category_name = request.POST.get("name", "").strip()
        if not category_name:
            messages.error(request, "Category name is required.")
        elif len(category_name) > 100:
            messages.error(request, "Category name must be 100 characters or fewer.")
        elif Category.objects.filter(name__iexact=category_name).exists():
            messages.error(request, "Category already exists.")
        else:
            try:
                with transaction.atomic():
                    Category.objects.create(name=category_name)
            except IntegrityError:
                messages.error(request, "Category already exists.")
            else:
                messages.success(request, "Category added successfully.")
        return redirect("categories:list")

    categories = Category.objects.annotate(total_tasks=Count("tasks"))
    return render(request, "categories/category_list.html", {
        "categories": categories,
    })


def category_detail(request, id):
    selected_category = get_object_or_404(Category, pk=id)
    task_list = selected_category.tasks.all()
    completed = task_list.filter(status=Task.Status.DONE).count()
    return render(request, "categories/category_detail.html", {
        "category": selected_category,
        "tasks": task_list,
        "total_count": task_list.count(),
        "completed_count": completed,
    })


def task_detail(request, task_id):
    try:
        task = Task.objects.get(pk=task_id)
    except Task.DoesNotExist:
        return JsonResponse({"error": "Task not found."}, status=404)

    if request.method == "POST" and request.POST.get("_method") == "DELETE":
        task.delete()
        messages.success(request, "Task deleted.")
        return redirect("task_list")

    if request.method == "DELETE":
        task.delete()
        return HttpResponse(status=204)

    form_submission = (
        request.method == "POST"
        and request.POST.get("_method") == "PUT"
    )
    if form_submission:
        data = request.POST
    elif request.method == "PUT":
        try:
            data = json.loads(request.body)
        except (json.JSONDecodeError, UnicodeDecodeError):
            return JsonResponse(
                {"error": "Request body must be valid JSON."},
                status=400,
            )
    else:
        response = JsonResponse(
            {"error": "Only PUT, DELETE, or form-based update/delete are supported."},
            status=405,
        )
        response["Allow"] = "POST, PUT, DELETE"
        return response

    if not isinstance(data, dict):
        return JsonResponse({"error": "Request body must be a JSON object."}, status=400)

    required_fields = {"title", "description", "status", "priority", "due_date"}
    missing_fields = required_fields - data.keys()
    if missing_fields:
        return JsonResponse(
            {"error": "Missing fields.", "fields": sorted(missing_fields)},
            status=400,
        )

    errors = {}
    title = data["title"]
    name = data.get("name", task.name)
    description = data["description"]
    status = data["status"]
    priority = data["priority"]
    category = task.category
    category_id = data.get("category")

    if not isinstance(title, str) or not title.strip():
        errors["title"] = "A non-empty title is required."
    elif len(title.strip()) > 200:
        errors["title"] = "Title must be 200 characters or fewer."

    if not isinstance(name, str) or len(name.strip()) > 100:
        errors["name"] = "Name must be text with 100 characters or fewer."

    if not isinstance(description, str):
        errors["description"] = "Description must be text."

    if status not in Task.Status.values:
        errors["status"] = "Choose a valid status."

    if priority not in Task.Priority.values:
        errors["priority"] = "Choose a valid priority."

    if "category" in data:
        if category_id in ("", None):
            category = None
        elif not isinstance(category_id, (str, int)):
            errors["category"] = "Choose a valid category."
        else:
            try:
                category = Category.objects.get(pk=category_id)
            except (Category.DoesNotExist, ValueError):
                errors["category"] = "Choose a valid category."

    due_date_input = data["due_date"]
    if due_date_input is not None and not isinstance(due_date_input, str):
        errors["due_date"] = "Due date must be a date string or null."
        due_date = None
    else:
        try:
            due_date = forms.DateField(required=False).clean(due_date_input)
        except forms.ValidationError:
            errors["due_date"] = "Enter a valid due date in YYYY-MM-DD format."
            due_date = None

    if errors:
        if form_submission:
            for error in errors.values():
                messages.error(request, error)
            return redirect("task_list")
        return JsonResponse({"errors": errors}, status=400)

    task.title = title.strip()
    task.name = name.strip()
    task.description = description
    task.status = status
    task.priority = priority
    task.due_date = due_date
    task.category = category
    task.save()

    if form_submission:
        messages.success(request, "Task updated successfully.")
        return redirect("task_list")

    return JsonResponse(
        {
            "id": task.pk,
            "title": task.title,
            "name": task.name,
            "description": task.description,
            "status": task.status,
            "priority": task.priority,
            "due_date": task.due_date.isoformat() if task.due_date else None,
            "category": {
                "id": task.category_id,
                "name": task.category.name,
            } if task.category_id else None,
        }
    )