from django.urls import path

from . import views


app_name = "categories"

urlpatterns = [
    path("", views.category_list, name="list"),
    path("<int:id>/", views.category_detail, name="detail"),
]
