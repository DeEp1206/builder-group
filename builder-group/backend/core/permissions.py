from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import Profile, Role

ALL = [Role.OWNER, Role.MANAGER, Role.SALES, Role.ACCOUNTS]


def user_role(user):
    if not user.is_authenticated:
        return None
    if user.is_superuser:
        return Role.OWNER
    profile = Profile.objects.filter(user=user).first()
    return profile.role if profile else None


def site_ids(user):
    """None means 'all sites' (owner). Otherwise the list of assigned site ids."""
    if user_role(user) == Role.OWNER:
        return None
    profile = Profile.objects.filter(user=user).first()
    return list(profile.sites.values_list("id", flat=True)) if profile else []


class RolePermission(BasePermission):
    """Views declare read_roles, write_roles and (optionally) edit_roles for PUT/PATCH/DELETE."""

    def has_permission(self, request, view):
        role = user_role(request.user)
        if role is None:
            return False
        if request.method in SAFE_METHODS:
            return role in getattr(view, "read_roles", ALL)
        write = getattr(view, "write_roles", [Role.OWNER])
        if request.method in ("PUT", "PATCH", "DELETE"):
            return role in getattr(view, "edit_roles", write)
        return role in write
