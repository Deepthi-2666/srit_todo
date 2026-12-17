from .models import UserProfile


def profile_context(request):
    profile = None
    if request.user.is_authenticated:
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
    return {"diary_profile": profile}
