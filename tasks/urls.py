from django.urls import include, path

from . import views


urlpatterns = [
    path("", views.task_list, name="task_list"),
    path("<int:task_id>/", views.task_detail, name="task_detail"),
    path(
        "categories/",
        include(("tasks.category_urls", "categories"), namespace="categories"),
    ),
]
