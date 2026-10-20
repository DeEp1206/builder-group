from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from . import views

router = DefaultRouter()
router.register("sites", views.SiteViewSet)
router.register("properties", views.PropertyViewSet)
router.register("customers", views.CustomerViewSet)
router.register("visits", views.VisitViewSet)
router.register("bookings", views.BookingViewSet)
router.register("installments", views.InstallmentViewSet)
router.register("transactions", views.TransactionViewSet)
router.register("cash-handovers", views.CashHandoverViewSet)
router.register("cash-collections", views.CashCollectionViewSet)

urlpatterns = [
    path("customer-sites/", views.CustomerSitesView.as_view()),
    path("auth/register/", views.RegisterView.as_view()),
    path("auth/token/", TokenObtainPairView.as_view()),
    path("auth/token/refresh/", TokenRefreshView.as_view()),
    path("me/", views.MeView.as_view()),
    path("customer-portal/", views.CustomerPortalView.as_view()),
    path("accounts/pending/", views.PendingAccountsView.as_view()),
    path("accounts/pending/<int:user_id>/", views.PendingAccountsView.as_view()),
    path("dashboard/", views.DashboardView.as_view()),
    path("", include(router.urls)),
]
