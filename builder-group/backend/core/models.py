from datetime import date

from django.conf import settings
from django.db import models
from django.db.models import Sum


class Role(models.TextChoices):
    OWNER = "owner", "Group Owner"
    MANAGER = "manager", "Site Manager"
    SALES = "sales", "Sales Employee"
    ACCOUNTS = "accounts", "Accounts Employee"
    CUSTOMER = "customer", "Customer"


class Site(models.Model):
    name = models.CharField(max_length=150)
    address = models.TextField(blank=True)
    city = models.CharField(max_length=80, default="Vadodara")
    project_type = models.CharField(max_length=20, default="flats", choices=[
        ("flats", "Flats"), ("shops", "Shops"), ("plots", "Residential plots"),
        ("bungalows", "Bungalows"), ("commercial", "Commercial building")])
    manager_name = models.CharField(max_length=100, blank=True)
    manager_phone = models.CharField(max_length=20, blank=True)
    status = models.CharField(max_length=15, default="active", choices=[
        ("planning", "Planning"), ("active", "Active"), ("completed", "Completed")])
    progress_percent = models.PositiveSmallIntegerField(default=0)
    expected_completion = models.DateField(null=True, blank=True)
    budget = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    map_url = models.URLField(blank=True)
    description = models.TextField(blank=True)
    contact_phone = models.CharField(max_length=60, blank=True)
    cover_image = models.CharField(max_length=255, blank=True)
    brochure_url = models.CharField(max_length=255, blank=True)
    amenities = models.JSONField(default=list, blank=True)
    published = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Profile(models.Model):
    class ApprovalStatus(models.TextChoices):
        PENDING = "pending", "Pending owner approval"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.SALES)
    phone = models.CharField(max_length=20, blank=True)
    sites = models.ManyToManyField(Site, blank=True, related_name="staff")
    customer = models.OneToOneField("Customer", null=True, blank=True, on_delete=models.SET_NULL, related_name="account")
    approval_status = models.CharField(max_length=10, choices=ApprovalStatus.choices, default=ApprovalStatus.APPROVED)
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    approved_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.user.username} ({self.role})"


class Property(models.Model):
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="properties")
    floor = models.CharField(max_length=20, blank=True)
    unit_no = models.CharField(max_length=30)
    kind = models.CharField(max_length=20, default="flat", choices=[
        ("flat", "Flat"), ("shop", "Shop"), ("plot", "Plot"),
        ("bungalow", "Bungalow"), ("office", "Office")])
    area_sqft = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    list_price = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    status = models.CharField(max_length=10, default="available", choices=[
        ("available", "Available"), ("reserved", "Reserved"),
        ("booked", "Booked"), ("sold", "Sold")])

    class Meta:
        unique_together = ("site", "unit_no")
        verbose_name_plural = "properties"

    def __str__(self):
        return f"{self.site.name} - {self.unit_no}"


class Customer(models.Model):
    name = models.CharField(max_length=150)
    phone = models.CharField(max_length=20, unique=True)
    email = models.EmailField(blank=True)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="created_customers")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.phone})"


class Visit(models.Model):
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name="visits")
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="visits")
    employee = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    visited_on = models.DateField(default=date.today)
    visit_period = models.CharField(max_length=12, blank=True, default="", choices=[
        ("", "Not set"), ("morning", "Morning"), ("afternoon", "Afternoon"), ("evening", "Evening")])
    followup_on = models.DateField(null=True, blank=True)
    followup_result = models.CharField(max_length=24, blank=True, default="", choices=[
        ("", "Not recorded"), ("interested", "Interested"), ("negotiation", "Negotiation"),
        ("contacted", "Reached – response pending"), ("no_answer", "No answer"),
        ("follow_up_required", "Needs follow-up"), ("price_high", "Price too high"),
        ("better_deal_elsewhere", "Better deal elsewhere"), ("not_interested", "Not interested"), ("booked", "Booked"), ("other", "Other")])
    followup_details = models.TextField(blank=True)
    second_followup_on = models.DateField(null=True, blank=True)
    second_followup_result = models.CharField(max_length=24, blank=True, default="", choices=[
        ("", "Not recorded"), ("interested", "Interested"), ("contacted", "Reached – response pending"),
        ("negotiation", "Negotiation"), ("no_answer", "No answer"), ("follow_up_required", "Needs follow-up"),
        ("price_high", "Price too high"), ("better_deal_elsewhere", "Better deal elsewhere"),
        ("not_interested", "Not interested"), ("booked", "Booked"), ("other", "Other")])
    second_followup_details = models.TextField(blank=True)
    second_visit_on = models.DateField(null=True, blank=True)
    second_visit_period = models.CharField(max_length=12, blank=True, default="", choices=[
        ("", "Not set"), ("morning", "Morning"), ("afternoon", "Afternoon"), ("evening", "Evening")])
    second_visit_notes = models.TextField(blank=True)
    not_interested_reason = models.CharField(max_length=24, blank=True, default="", choices=[
        ("", "Not specified"), ("better_deal_elsewhere", "Got a better deal elsewhere"),
        ("price", "Price issue"), ("location", "Location"), ("unit_or_layout", "Unit type or layout"),
        ("financing", "Financing issue"), ("timing", "Timing"),
        ("purchased_elsewhere", "Purchased elsewhere"), ("other", "Other")])
    property_kind = models.CharField(max_length=30, blank=True)
    budget = models.DecimalField(max_digits=14, decimal_places=2, null=True, blank=True)
    requirements = models.TextField(blank=True)
    status = models.CharField(max_length=15, default="interested", choices=[
        ("interested", "Interested"), ("followup", "Follow-up"), ("negotiation", "Negotiation"),
        ("price_high", "Price too high"), ("booked", "Booked"), ("not_interested", "Not interested")])
    next_followup = models.DateField(null=True, blank=True)
    next_followup_period = models.CharField(max_length=12, blank=True, default="", choices=[
        ("", "Not set"), ("morning", "Morning"), ("afternoon", "Afternoon"), ("evening", "Evening")])
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-visited_on", "-id"]


class Booking(models.Model):
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name="bookings")
    unit = models.ForeignKey(Property, on_delete=models.PROTECT, related_name="bookings")
    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="bookings")
    agreed_price = models.DecimalField(max_digits=14, decimal_places=2)
    booking_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    booked_on = models.DateField(default=date.today)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL)

    class Meta:
        ordering = ["-booked_on", "-id"]

    @property
    def collected(self):
        return self.transactions.filter(kind="in", status="approved").aggregate(s=Sum("amount"))["s"] or 0

    @property
    def dues(self):
        return self.agreed_price - self.collected


class Installment(models.Model):
    booking = models.ForeignKey(Booking, on_delete=models.CASCADE, related_name="installments")
    due_date = models.DateField()
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    paid_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    is_delayed = models.BooleanField(default=False)

    class Meta:
        ordering = ["due_date", "id"]

    @property
    def remaining(self):
        return self.amount - self.paid_amount


class Transaction(models.Model):
    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="transactions")
    booking = models.ForeignKey(Booking, null=True, blank=True, on_delete=models.SET_NULL, related_name="transactions")
    date = models.DateField(default=date.today)
    kind = models.CharField(max_length=3, choices=[("in", "Money in"), ("out", "Money out")])
    category = models.CharField(max_length=40, default="Other")
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    method = models.CharField(max_length=10, default="bank", choices=[
        ("cash", "Cash"), ("bank", "Bank"), ("upi", "UPI"), ("cheque", "Cheque")])
    remarks = models.CharField(max_length=255, blank=True)
    attachment = models.FileField(upload_to="receipts/", null=True, blank=True)
    status = models.CharField(max_length=10, default="approved", choices=[
        ("pending", "Pending approval"), ("approved", "Approved")])
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]


class CashHandover(models.Model):
    class Status(models.TextChoices):
        PENDING_MANAGER = "pending_manager", "Waiting for manager"
        WITH_MANAGER = "with_manager", "Received by manager"
        PENDING_OWNER = "pending_owner", "Waiting for owner"
        COMPLETE = "complete", "Received by owner"

    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="cash_handovers")
    # Nullable for legacy per-customer handovers; new rows represent a daily batch.
    booking = models.ForeignKey(Booking, null=True, blank=True, on_delete=models.PROTECT, related_name="cash_handovers")
    date = models.DateField(default=date.today)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    manager = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="cash_handovers_assigned")
    source_handovers = models.ManyToManyField("self", symmetrical=False, blank=True, related_name="forwarded_batches")
    method = models.CharField(max_length=10, default="cash", choices=[
        ("cash", "Cash"), ("bank", "Bank"), ("upi", "UPI"), ("cheque", "Cheque")])
    notes = models.CharField(max_length=255, blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING_MANAGER)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="cash_handovers_created")
    manager_received_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="cash_handovers_received_as_manager")
    manager_received_at = models.DateTimeField(null=True, blank=True)
    owner_received_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="cash_handovers_received_as_owner")
    owner_received_at = models.DateTimeField(null=True, blank=True)
    transaction = models.OneToOneField(Transaction, null=True, blank=True, on_delete=models.SET_NULL, related_name="cash_handover")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]


class CashCollection(models.Model):
    """An individual customer payment awaiting inclusion in a daily cash handover."""
    booking = models.ForeignKey(Booking, on_delete=models.PROTECT, related_name="cash_collections")
    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="cash_collections")
    date = models.DateField(default=date.today)
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    method = models.CharField(max_length=10, default="cash", choices=[
        ("cash", "Cash"), ("bank", "Bank"), ("upi", "UPI"), ("cheque", "Cheque")])
    notes = models.CharField(max_length=255, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="cash_collections_created")
    handover = models.ForeignKey(CashHandover, null=True, blank=True, on_delete=models.SET_NULL, related_name="collections")
    transaction = models.OneToOneField(Transaction, null=True, blank=True, on_delete=models.SET_NULL, related_name="cash_collection")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date", "-id"]
