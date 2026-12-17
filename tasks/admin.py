from django.contrib import admin
from .models import Category, Task


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name",)
    search_fields = ("name",)


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "name",
        "category",
        "status",
        "priority",
        "due_date",
        "created_at",
    )
    list_filter = ("category", "status", "priority")
    search_fields = ("title", "description")
    actions = ["delete_selected"]