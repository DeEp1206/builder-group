import calendar
from datetime import date, timedelta
from decimal import Decimal

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email
from django.db import transaction as dbtx
from django.db.models import Count, DecimalField, ExpressionWrapper, F, Prefetch, Q, Sum
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Booking, CashCollection, CashHandover, Customer, Installment, Profile, Property, Role, Site, Transaction, Visit
from .permissions import RolePermission, site_ids, user_role
from .serializers import (BookingSerializer, CashCollectionSerializer, CashHandoverSerializer, CustomerSerializer, InstallmentSerializer,
                          PropertySerializer, SiteSerializer, TransactionSerializer, VisitSerializer)

O, M, S, A = Role.OWNER, Role.MANAGER, Role.SALES, Role.ACCOUNTS


def add_months(d, n):
    m = d.month - 1 + n
    y, m = d.year + m // 12, m % 12 + 1
    return date(y, m, min(d.day, calendar.monthrange(y, m)[1]))


def require_roles(request, *roles):
    if user_role(request.user) not in roles:
        raise PermissionDenied("Your role cannot do this.")


class ScopedViewSet(viewsets.ModelViewSet):
    """Limits every query to the sites the user is assigned to (owner sees all)."""
    permission_classes = [RolePermission]
    site_field = "site"
    filter_fields = []

    def get_queryset(self):
        qs = super().get_queryset()
        ids = site_ids(self.request.user)
        if ids is not None and self.site_field:
            qs = qs.filter(**{self.site_field + "__in": ids})
        for f in self.filter_fields:
            if f in self.request.query_params:
                qs = qs.filter(**{f: self.request.query_params[f]})
        return qs

    def check_site(self, site):
        ids = site_ids(self.request.user)
        if ids is not None and site.id not in ids:
            raise PermissionDenied("You are not assigned to this site.")


class SiteViewSet(ScopedViewSet):
    queryset = Site.objects.annotate(
        available_count=Count("properties", filter=Q(properties__status="available")),
        booked_count=Count("properties", filter=Q(properties__status="booked")),
    ).order_by("name")
    serializer_class = SiteSerializer
    site_field = "id"
    write_roles = [O]


class PropertyViewSet(ScopedViewSet):
    queryset = Property.objects.select_related("site").order_by("site__name", "unit_no")
    serializer_class = PropertySerializer
    filter_fields = ["status", "site"]
    write_roles = [O, M]

    def perform_create(self, serializer):
        self.check_site(serializer.validated_data["site"])
        serializer.save()


class CustomerViewSet(ScopedViewSet):
    queryset = Customer.objects.order_by("-created_at")
    serializer_class = CustomerSerializer
    site_field = None
    write_roles = [O, M, S]

    def get_queryset(self):
        queryset = super().get_queryset()
        ids = site_ids(self.request.user)
        lookup_id = self.request.query_params.get("lookup_id")
        if lookup_id is not None:
            require_roles(self.request, O, M, S)
            if not lookup_id.isdecimal():
                raise ValidationError({"lookup_id": "Enter the customer ID shown in their account."})
            visits = Visit.objects.all() if ids is None else Visit.objects.filter(site_id__in=ids)
            bookings = Booking.objects.all() if ids is None else Booking.objects.filter(site_id__in=ids)
            return queryset.filter(id=int(lookup_id), account__role=Role.CUSTOMER).prefetch_related(
                Prefetch("visits", queryset=visits.select_related("site")),
                Prefetch("bookings", queryset=bookings.select_related("site", "unit")),
            )
        if ids is None:
            return queryset.prefetch_related(
                "visits__site", "bookings__site", "bookings__unit"
            )
        visits = Visit.objects.filter(site_id__in=ids).select_related("site")
        bookings = Booking.objects.filter(site_id__in=ids).select_related("site", "unit")
        return queryset.filter(
            Q(visits__site_id__in=ids) | Q(bookings__site_id__in=ids) | Q(created_by=self.request.user)
        ).distinct().prefetch_related(
            Prefetch("visits", queryset=visits),
            Prefetch("bookings", queryset=bookings),
        )

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def perform_destroy(self, instance):
        if instance.bookings.exists():
            raise ValidationError("This customer has a booking and cannot be deleted. Keep the record for booking and payment history.")
        instance.delete()


class VisitViewSet(ScopedViewSet):
    queryset = Visit.objects.select_related("customer", "site", "employee")
    serializer_class = VisitSerializer
    filter_fields = ["customer", "site", "status"]
    read_roles = [O, M, S]
    write_roles = [O, M, S]

    def perform_create(self, serializer):
        self.check_site(serializer.validated_data["site"])
        serializer.save(employee=self.request.user)


class BookingViewSet(ScopedViewSet):
    queryset = Booking.objects.select_related("customer", "unit__site", "site")
    serializer_class = BookingSerializer
    write_roles = [O, M, S]
    edit_roles = [O]

    def perform_create(self, serializer):
        unit = serializer.validated_data["unit"]
        self.check_site(unit.site)
        if unit.status in ("booked", "sold"):
            raise ValidationError("This unit is already booked.")
        with dbtx.atomic():
            b = serializer.save(site=unit.site, created_by=self.request.user)
            unit.status = "booked"
            unit.save(update_fields=["status"])
            if b.booking_amount > 0:
                Transaction.objects.create(
                    site=b.site, booking=b, date=b.booked_on, kind="in", category="Booking amount",
                    amount=b.booking_amount, remarks=f"Booking {unit}", created_by=self.request.user)

    @action(detail=True, methods=["post"])
    def schedule(self, request, pk=None):
        """Body: {"count": 6, "first_due": "2026-12-01"}. Splits what is still unplanned equally, monthly."""
        require_roles(request, O, M, A)
        b = self.get_object()
        try:
            count = int(request.data.get("count", 1))
            first = date.fromisoformat(request.data["first_due"])
        except (KeyError, ValueError):
            raise ValidationError("Send count (number) and first_due (YYYY-MM-DD).")
        if count < 1:
            raise ValidationError("Count must be at least 1.")
        b.installments.filter(paid_amount=0).delete()
        open_left = sum((i.remaining for i in b.installments.all()), Decimal(0))
        to_plan = b.agreed_price - b.collected - open_left
        if to_plan <= 0:
            raise ValidationError("Nothing left to schedule for this booking.")
        each = (to_plan / count).quantize(Decimal("0.01"))
        for n in range(count):
            amt = each if n < count - 1 else to_plan - each * (count - 1)
            Installment.objects.create(booking=b, due_date=add_months(first, n), amount=amt)
        return Response(BookingSerializer(b).data)


class InstallmentViewSet(ScopedViewSet):
    queryset = Installment.objects.select_related("booking__customer", "booking__unit__site")
    serializer_class = InstallmentSerializer
    site_field = "booking__site"
    filter_fields = ["booking"]
    read_roles = [O, M, S, A]
    write_roles = [O, M, S, A]
    edit_roles = [O, M, A]

    def perform_create(self, serializer):
        booking = serializer.validated_data["booking"]
        self.check_site(booking.site)
        amount = serializer.validated_data["amount"]
        scheduled_remaining = sum((item.remaining for item in booking.installments.all()), Decimal(0))
        available_to_schedule = booking.dues - scheduled_remaining
        if amount <= 0 or amount > available_to_schedule:
            raise ValidationError(f"Installment amount must be above ₹0 and no more than ₹{available_to_schedule}.")
        serializer.save()

    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        """Body: {"amount": 100000, "method": "upi"}. Records the payment and the income entry together."""
        require_roles(request, O, M, S, A)
        inst = self.get_object()
        try:
            amt = Decimal(str(request.data.get("amount", inst.remaining)))
        except Exception:
            raise ValidationError("Amount is not a number.")
        if amt <= 0 or amt > inst.remaining:
            raise ValidationError(f"Amount must be between 0 and {inst.remaining}.")
        with dbtx.atomic():
            inst.paid_amount += amt
            inst.save(update_fields=["paid_amount"])
            Transaction.objects.create(
                site=inst.booking.site, booking=inst.booking, kind="in", category="Installment",
                amount=amt, method=request.data.get("method", "bank"),
                remarks=f"Installment due {inst.due_date}", created_by=request.user)
        return Response(InstallmentSerializer(inst).data)

    @action(detail=True, methods=["post"])
    def delay(self, request, pk=None):
        require_roles(request, O, M, S, A)
        installment = self.get_object()
        if installment.remaining <= 0:
            raise ValidationError("A fully paid installment cannot be marked delayed.")
        installment.is_delayed = True
        installment.save(update_fields=["is_delayed"])
        return Response(InstallmentSerializer(installment).data)


class TransactionViewSet(ScopedViewSet):
    queryset = Transaction.objects.select_related("site", "created_by")
    serializer_class = TransactionSerializer
    filter_fields = ["site", "kind", "status"]
    read_roles = [O, M, A]
    write_roles = [O, M, S, A]
    edit_roles = [O]  # financial corrections are owner-only

    def perform_create(self, serializer):
        self.check_site(serializer.validated_data["site"])
        d = serializer.validated_data
        role = user_role(self.request.user)
        if role == S and d["kind"] != "out":
            raise PermissionDenied("Sales staff can record expenses here, but cannot add income transactions.")
        big_expense = d["kind"] == "out" and d["amount"] > settings.APPROVAL_THRESHOLD
        # Sales and managers are recording cash they have already spent from their daily funds.
        # Those entries are visible in the daily reconciliation immediately.
        needs_approval = big_expense and role not in (O, M, S)
        serializer.save(created_by=self.request.user, status="pending" if needs_approval else "approved")

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        require_roles(request, O, M)
        t = self.get_object()
        t.status, t.approved_by = "approved", request.user
        t.save(update_fields=["status", "approved_by"])
        return Response(TransactionSerializer(t).data)




class CashHandoverViewSet(ScopedViewSet):
    queryset = CashHandover.objects.select_related(
        "site", "booking__customer", "booking__site", "booking__unit", "created_by",
        "manager", "manager_received_by", "owner_received_by", "transaction",
    )
    serializer_class = CashHandoverSerializer
    filter_fields = ["site", "status", "date"]
    read_roles = [O, M, S]
    write_roles = [O, M, S]
    edit_roles = []

    def get_queryset(self):
        queryset = super().get_queryset()
        if user_role(self.request.user) == S:
            queryset = queryset.filter(created_by=self.request.user)
        return queryset

    def perform_create(self, serializer):
        data = serializer.validated_data
        site = data.get("site")
        day = data.get("date", date.today())
        self.check_site(site)
        role = user_role(self.request.user)
        if role == S:
            manager = data.get("manager")
            if manager is None or not Profile.objects.filter(user=manager, role=M, approval_status="approved", sites=site).exists():
                raise ValidationError({"manager": "Choose an approved manager assigned to this site."})
            receipts = CashCollection.objects.filter(site=site, date=day, created_by=self.request.user, handover__isnull=True)
            total = receipts.aggregate(total=Sum("amount"))["total"] or Decimal("0")
            if total <= 0:
                raise ValidationError("There are no unhanded customer collections for this site and date.")
            amount = data.get("amount")
            if amount is None or amount < 0 or amount > total:
                raise ValidationError({"amount": f"Enter a handover amount from ₹0 to ₹{total} collected."})
            with dbtx.atomic():
                handover = serializer.save(site=site, date=day, manager=manager, amount=amount,
                    created_by=self.request.user, status=CashHandover.Status.PENDING_MANAGER)
                receipts.update(handover=handover)
        elif role == M:
            # The site manager combines all sales batches received at this site, then
            # makes one end-of-day handover to the owner for the site.
            if not Profile.objects.filter(user=self.request.user, role=M, approval_status="approved", sites=site).exists():
                raise PermissionDenied("You must be an approved manager assigned to this site.")
            sources = CashHandover.objects.filter(site=site, date=day,
                status=CashHandover.Status.WITH_MANAGER, forwarded_batches__isnull=True)
            received = sources.aggregate(total=Sum("amount"))["total"] or Decimal("0")
            if not sources.exists():
                raise ValidationError("There are no sales handovers awaiting your end-of-day owner transfer.")
            amount = data.get("amount")
            if amount is None or amount < 0 or amount > received:
                raise ValidationError({"amount": f"Enter an owner handover from ₹0 to ₹{received} received."})
            with dbtx.atomic():
                outgoing = serializer.save(site=site, date=day, manager=self.request.user, amount=amount,
                    created_by=self.request.user, status=CashHandover.Status.PENDING_OWNER,
                    manager_received_by=self.request.user, manager_received_at=timezone.now())
                outgoing.source_handovers.set(sources)
        else:
            raise PermissionDenied("Only Sales and the assigned Manager can submit daily cash handovers.")

    @action(detail=False, methods=["get"], url_path="managers")
    def managers(self, request):
        require_roles(request, O, M, S)
        try:
            site_id = int(request.query_params["site"])
        except (KeyError, ValueError):
            raise ValidationError({"site": "Select a site first."})
        self.check_site(Site.objects.get(pk=site_id))
        profiles = Profile.objects.filter(role=M, approval_status="approved", sites__id=site_id).select_related("user").order_by("user__username")
        return Response([{"id": p.user_id, "username": p.user.get_full_name() or p.user.username} for p in profiles])

    def record_collection(self, collection, approver):
        booking = Booking.objects.select_for_update().get(pk=collection.booking_id)
        if collection.amount > booking.dues:
            raise ValidationError(f"Collection for {booking.customer.name} exceeds their remaining balance of ₹{booking.dues}.")
        entry = Transaction.objects.create(
            site=collection.site, booking=booking, date=collection.date, kind="in",
            category="Customer collection", amount=collection.amount, method=collection.method,
            remarks=f"Customer collection from {booking.customer.name}; daily handover #{collection.handover_id}",
            status="approved", created_by=collection.created_by, approved_by=approver,
        )
        still_to_allocate = collection.amount
        for installment in booking.installments.filter(amount__gt=F("paid_amount")).order_by("due_date", "id"):
            if still_to_allocate <= 0:
                break
            paid = min(still_to_allocate, installment.remaining)
            installment.paid_amount += paid
            installment.save(update_fields=["paid_amount"])
            still_to_allocate -= paid
        collection.transaction = entry
        collection.save(update_fields=["transaction"])
        return entry

    @action(detail=True, methods=["post"], url_path="confirm-manager-receipt")
    def confirm_manager_receipt(self, request, pk=None):
        require_roles(request, M)
        handover = self.get_object()
        if handover.status != CashHandover.Status.PENDING_MANAGER or handover.manager_id != request.user.id:
            raise ValidationError("This collection is not waiting for manager receipt.")
        with dbtx.atomic():
            for collection in handover.collections.select_related("booking").all():
                self.record_collection(collection, request.user)
            handover.status = CashHandover.Status.WITH_MANAGER
            handover.manager_received_by = request.user
            handover.manager_received_at = timezone.now()
            handover.save(update_fields=["status", "manager_received_by", "manager_received_at"])
        return Response(CashHandoverSerializer(handover).data)

    @action(detail=True, methods=["post"], url_path="confirm-owner-receipt")
    def confirm_owner_receipt(self, request, pk=None):
        require_roles(request, O)
        handover = self.get_object()
        if handover.status != CashHandover.Status.PENDING_OWNER:
            raise ValidationError("This handover is not waiting for owner receipt.")
        with dbtx.atomic():
            handover.status = CashHandover.Status.COMPLETE
            handover.owner_received_by = request.user
            handover.owner_received_at = timezone.now()
            handover.save(update_fields=["status", "owner_received_by", "owner_received_at"])
            sources = handover.source_handovers.all()
            sources.update(status=CashHandover.Status.COMPLETE, owner_received_by=request.user, owner_received_at=timezone.now())
        return Response(CashHandoverSerializer(handover).data)


class CashCollectionViewSet(ScopedViewSet):
    queryset = CashCollection.objects.select_related("site", "booking__customer", "booking__unit", "created_by", "handover")
    serializer_class = CashCollectionSerializer
    filter_fields = ["site", "date"]
    read_roles = [O, M, S]
    write_roles = [S]
    edit_roles = []

    def get_queryset(self):
        qs = super().get_queryset()
        if user_role(self.request.user) == S:
            qs = qs.filter(created_by=self.request.user)
        return qs

    def perform_create(self, serializer):
        booking = serializer.validated_data["booking"]
        self.check_site(booking.site)
        amount = serializer.validated_data["amount"]
        pending = CashCollection.objects.filter(booking=booking, transaction__isnull=True).aggregate(total=Sum("amount"))["total"] or Decimal("0")
        if amount > booking.dues - pending:
            raise ValidationError(f"Amount exceeds the uncollected customer balance of ₹{booking.dues - pending}.")
        serializer.save(site=booking.site, created_by=self.request.user)

    @action(detail=False, methods=["get"], url_path="daily-summary")
    def daily_summary(self, request):
        require_roles(request, O, M, S)
        try:
            site_id = int(request.query_params["site"])
            day = date.fromisoformat(request.query_params["date"])
        except (KeyError, ValueError):
            raise ValidationError("Select a site and date.")
        self.check_site(Site.objects.get(pk=site_id))
        qs = self.get_queryset().filter(site_id=site_id, date=day)
        receipts = [{"id": c.id, "customer": c.booking.customer.name, "phone": c.booking.customer.phone,
            "home": c.booking.unit.unit_no, "amount": c.amount, "method": c.method,
            "notes": c.notes, "entered_by": c.created_by.username if c.created_by_id else "—",
            "handed_over": bool(c.handover_id)} for c in qs]
        totals = qs.aggregate(total=Sum("amount"))["total"] or Decimal("0")
        expenses = list(Transaction.objects.filter(site_id=site_id, date=day, kind="out").order_by("-id").values(
            "category", "amount", "status", "remarks", "method", "created_by_id",
            "created_by__username", "created_by__first_name", "created_by__last_name"))
        for expense in expenses:
            name = " ".join(part for part in (expense["created_by__first_name"], expense["created_by__last_name"]) if part)
            expense["used_by"] = name or expense["created_by__username"] or "Unknown"
        manager_receipts = (CashHandover.objects.filter(site_id=site_id, date=day,
            status=CashHandover.Status.WITH_MANAGER, forwarded_batches__isnull=True)
            if user_role(request.user) == M else CashHandover.objects.none())
        manager_received_total = manager_receipts.aggregate(total=Sum("amount"))["total"] or Decimal("0")
        manager_cash_expense_total = (Transaction.objects.filter(site_id=site_id, date=day, kind="out", method="cash", status="approved", created_by__profile__role=M).aggregate(total=Sum("amount"))["total"] or Decimal("0")) if user_role(request.user) == M else Decimal("0")
        sales_cash_expense_total = sum((e["amount"] for e in expenses if e["status"] == "approved" and e["method"] == "cash" and e["created_by_id"] == request.user.id), Decimal("0")) if user_role(request.user) == S else Decimal("0")
        return Response({"collections": receipts, "collection_total": totals, "expenses": expenses,
            "expense_total": sum((e["amount"] for e in expenses if e["status"] == "approved"), Decimal("0")),
            "cash_expense_total": sum((e["amount"] for e in expenses if e["status"] == "approved" and e["method"] == "cash"), Decimal("0")),
            "manager_receipts": [{"id": h.id, "manager": h.manager.get_full_name() or h.manager.username if h.manager_id else "—", "entered_by": h.created_by.username if h.created_by_id else "—", "payments": h.collections.count(), "amount": h.amount} for h in manager_receipts],
            "manager_cash_received_total": manager_received_total,
            "manager_cash_expense_total": manager_cash_expense_total,
            "sales_cash_expense_total": sales_cash_expense_total,
            "pending_expense_total": sum((e["amount"] for e in expenses if e["status"] == "pending"), Decimal("0"))})


class CustomerSitesView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        sites = Site.objects.filter(published=True).order_by("name")
        return Response([{
            "id": site.id,
            "name": site.name,
            "city": site.city,
            "address": site.address,
            "project_type": site.project_type,
            "project_type_label": site.get_project_type_display(),
            "description": site.description,
            "contact_phone": site.contact_phone,
            "map_url": site.map_url,
            "cover_image": site.cover_image,
            "brochure_url": site.brochure_url,
            "amenities": site.amenities,
        } for site in sites])


class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        data = request.data
        role = data.get("role")
        if role not in (Role.CUSTOMER, Role.MANAGER, Role.SALES):
            raise ValidationError({"role": "Choose Customer, Manager, or Sales. Owner and Accounts access are assigned by the owner."})

        username = str(data.get("username", "")).strip()
        name = str(data.get("name", "")).strip()
        phone = str(data.get("phone", "")).strip()
        email = str(data.get("email", "")).strip().lower()
        password = data.get("password", "")
        if not username or not name or not phone or not password:
            raise ValidationError("Name, username, mobile number, and password are required.")
        if len(username) > 150:
            raise ValidationError({"username": "Username must be 150 characters or fewer."})
        if len(password) < 8:
            raise ValidationError({"password": "Password must be at least 8 characters."})
        if get_user_model().objects.filter(username__iexact=username).exists():
            raise ValidationError({"username": "That username is already taken."})
        if email:
            try:
                validate_email(email)
            except DjangoValidationError:
                raise ValidationError({"email": "Enter a valid email address."})

        if role == Role.CUSTOMER and Customer.objects.filter(phone=phone).exists():
            raise ValidationError({"phone": "This mobile number is already in company records. Contact the office so your existing bookings can be linked safely."})

        user_model = get_user_model()
        with dbtx.atomic():
            user = user_model.objects.create_user(
                username=username, password=password, email=email, first_name=name,
                is_active=(role == Role.CUSTOMER),
            )
            profile = Profile.objects.create(
                user=user, role=role, phone=phone,
                approval_status=Profile.ApprovalStatus.APPROVED if role == Role.CUSTOMER else Profile.ApprovalStatus.PENDING,
            )
            if role == Role.CUSTOMER:
                customer = Customer.objects.create(name=name, phone=phone, email=email)
                profile.customer = customer
                profile.save(update_fields=["customer"])
        if role == Role.CUSTOMER:
            return Response({"status": "active", "message": "Your customer account is ready. You can sign in."}, status=201)
        return Response({"status": "pending", "message": "Your staff account request was sent to the owner for approval."}, status=201)


class PendingAccountsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        require_roles(request, O)
        pending = Profile.objects.filter(approval_status=Profile.ApprovalStatus.PENDING).select_related("user").order_by("user__date_joined")
        return Response([{
            "id": p.user_id, "username": p.user.username, "name": p.user.first_name,
            "phone": p.phone, "role": p.role, "email": p.user.email,
            "requested_at": p.user.date_joined,
        } for p in pending])

    def post(self, request, user_id):
        require_roles(request, O)
        try:
            profile = Profile.objects.select_related("user").get(
                user_id=user_id, approval_status=Profile.ApprovalStatus.PENDING,
                role__in=[Role.MANAGER, Role.SALES],
            )
        except Profile.DoesNotExist:
            raise ValidationError("This staff request is no longer pending.")
        requested_sites = request.data.get("site_ids", [])
        if not isinstance(requested_sites, list):
            raise ValidationError({"site_ids": "Choose one or more sites."})
        requested_sites = list(dict.fromkeys(requested_sites))
        if not requested_sites:
            raise ValidationError({"site_ids": "Assign at least one site before approving this account."})
        matching_sites = Site.objects.filter(id__in=requested_sites)
        if matching_sites.count() != len(requested_sites):
            raise ValidationError({"site_ids": "One or more selected sites do not exist."})
        with dbtx.atomic():
            profile.sites.set(matching_sites)
            profile.approval_status = Profile.ApprovalStatus.APPROVED
            profile.approved_by = request.user
            profile.approved_at = timezone.now()
            profile.user.is_active = True
            profile.user.save(update_fields=["is_active"])
            profile.save(update_fields=["approval_status", "approved_by", "approved_at"])
        return Response({"message": f"{profile.user.username} is approved and can now sign in."})

    def delete(self, request, user_id):
        require_roles(request, O)
        try:
            profile = Profile.objects.select_related("user").get(
                user_id=user_id, approval_status=Profile.ApprovalStatus.PENDING,
                role__in=[Role.MANAGER, Role.SALES],
            )
        except Profile.DoesNotExist:
            raise ValidationError("This staff request is no longer pending.")
        profile.approval_status = Profile.ApprovalStatus.REJECTED
        profile.user.is_active = False
        profile.user.save(update_fields=["is_active"])
        profile.save(update_fields=["approval_status"])
        return Response({"message": "The staff account request was rejected."}, status=200)


class CustomerPortalView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if user_role(request.user) != Role.CUSTOMER:
            raise PermissionDenied("This page is for customer accounts.")
        profile = Profile.objects.select_related("customer").filter(user=request.user).first()
        if not profile:
            return Response({"bookings": []})
        customer_id = profile.customer_id
        if not customer_id and profile.phone:
            customer_id = Customer.objects.filter(phone=profile.phone).values_list("id", flat=True).first()
            if customer_id:
                profile.customer_id = customer_id
                profile.save(update_fields=["customer"])
        if not customer_id:
            return Response({"customer_id": None, "bookings": []})
        bookings = Booking.objects.filter(customer_id=customer_id).select_related("site", "unit").prefetch_related("installments").order_by("-booked_on")
        return Response({"customer_id": customer_id, "bookings": [{
            "id": booking.id, "booked_on": booking.booked_on, "site": booking.site.name,
            "unit": booking.unit.unit_no, "agreed_price": booking.agreed_price,
            "booking_amount": booking.booking_amount,
            "collected": booking.collected, "dues": booking.dues,
            "installments": [{
                "due_date": item.due_date, "amount": item.amount, "paid_amount": item.paid_amount,
                "remaining": item.remaining, "is_delayed": item.is_delayed,
            } for item in booking.installments.all()],
        } for booking in bookings]})

class MeView(APIView):
    def get(self, request):
        ids = site_ids(request.user)
        profile = Profile.objects.filter(user=request.user).first()
        customer_id = profile.customer_id if profile and profile.role == Role.CUSTOMER else None
        if profile and profile.role == Role.CUSTOMER and not customer_id and profile.phone:
            customer_id = Customer.objects.filter(phone=profile.phone).values_list("id", flat=True).first()
            if customer_id:
                profile.customer_id = customer_id
                profile.save(update_fields=["customer"])
        return Response({
            "id": request.user.id,
            "username": request.user.username,
            "name": request.user.first_name,
            "role": user_role(request.user),
            "customer_id": customer_id,
            "site_ids": ids,
            "approval_status": profile.approval_status if profile else "approved",
        })


def num(x):
    return float(x or 0)


class DashboardView(APIView):
    def get(self, request):
        role = user_role(request.user)
        if role not in (O, M, S, A):
            raise PermissionDenied("This page is for staff accounts.")
        ids = site_ids(request.user)
        sites = Site.objects.all() if ids is None else Site.objects.filter(id__in=ids)
        if request.query_params.get("site"):
            sites = sites.filter(id=request.query_params["site"])
        today = timezone.localdate()
        month_start = today.replace(day=1)
        money = role != S  # sales staff do not see company finances

        visits = Visit.objects.filter(site__in=sites)
        followups = visits.filter(
            next_followup__isnull=False,
            status__in=["interested", "followup", "negotiation", "price_high"],
        ).order_by("next_followup", "-id")
        due_followups = followups.filter(next_followup__lte=today)
        installments_due_soon = Installment.objects.filter(
            booking__site__in=sites,
            due_date__lte=today + timedelta(days=4),
        ).filter(amount__gt=F("paid_amount")).select_related(
            "booking__customer", "booking__site", "booking__unit"
        ).order_by("due_date", "id")
        data = {
            "role": role,
            "totals": {
                "sites": sites.count(),
                "active_sites": sites.filter(status="active").count(),
                "units": Property.objects.filter(site__in=sites).count(),
                "visits_this_month": visits.filter(visited_on__gte=month_start).count(),
                "bookings": Booking.objects.filter(site__in=sites).count(),
            },
            "inventory": {s: Property.objects.filter(site__in=sites, status=s).count()
                          for s in ("available", "reserved", "booked", "sold")},
            "followups_due": due_followups.count(),
            "followups": [{"customer": v.customer.name, "phone": v.customer.phone, "site": v.site.name, "due": v.next_followup,
                           "status": v.followup_result or v.status, "is_due": v.next_followup <= today,
                           "period": v.next_followup_period}
                          for v in followups.select_related("customer", "site")[:8]],
            "installments_due_soon": [{
                "id": item.id,
                "customer": item.booking.customer.name,
                "phone": item.booking.customer.phone,
                "site": item.booking.site.name,
                "unit": item.booking.unit.unit_no,
                "due": item.due_date,
                "remaining": num(item.remaining),
                "days_until": (item.due_date - today).days,
                "is_delayed": item.is_delayed,
            } for item in installments_due_soon[:12]],
            "finance": None, "per_site": [],
        }
        if not money:
            return Response(data)

        approved = Transaction.objects.filter(site__in=sites, status="approved")
        total = lambda q: num(q.aggregate(s=Sum("amount"))["s"])
        rem = ExpressionWrapper(F("amount") - F("paid_amount"),
                                output_field=DecimalField(max_digits=14, decimal_places=2))
        insts = Installment.objects.filter(booking__site__in=sites)
        bookings = Booking.objects.filter(site__in=sites)
        sale_value = num(bookings.aggregate(s=Sum("agreed_price"))["s"])
        collected = total(approved.filter(kind="in", booking__isnull=False))
        data["finance"] = {
            "received_today": total(approved.filter(kind="in", date=today)),
            "spent_today": total(approved.filter(kind="out", date=today)),
            "received_month": total(approved.filter(kind="in", date__gte=month_start)),
            "spent_month": total(approved.filter(kind="out", date__gte=month_start)),
            "received_total": total(approved.filter(kind="in")),
            "spent_total": total(approved.filter(kind="out")),
            "sale_value": sale_value,            # agreed prices, NOT money in hand
            "collected_on_sales": collected,
            "customer_dues": sale_value - collected,
            "overdue_installments": num(insts.filter(due_date__lt=today).aggregate(s=Sum(rem))["s"]),
            "pending_approvals": Transaction.objects.filter(site__in=sites, status="pending").count(),
        }
        f = data["finance"]
        f["net_cash"] = f["received_total"] - f["spent_total"]
        for s in sites:
            tx = approved.filter(site=s)
            data["per_site"].append({
                "id": s.id, "name": s.name, "status": s.status, "progress": s.progress_percent,
                "budget": num(s.budget),
                "received": total(tx.filter(kind="in")), "spent": total(tx.filter(kind="out")),
                "net_remaining": total(tx.filter(kind="in")) - total(tx.filter(kind="out")),
                "visits_this_month": visits.filter(site=s, visited_on__gte=month_start).count(),
                "bookings": s.bookings.count(),
            })
        return Response(data)
