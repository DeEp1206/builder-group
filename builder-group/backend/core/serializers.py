from rest_framework import serializers
from django.db.models import F, Sum

from .models import Booking, CashCollection, CashHandover, Customer, Installment, Property, Site, Transaction, Visit


class SiteSerializer(serializers.ModelSerializer):
    available_count = serializers.IntegerField(read_only=True)
    booked_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Site
        fields = "__all__"


class PropertySerializer(serializers.ModelSerializer):
    site_name = serializers.CharField(source="site.name", read_only=True)

    class Meta:
        model = Property
        fields = "__all__"


class VisitSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    customer_phone = serializers.CharField(source="customer.phone", read_only=True)
    site_name = serializers.CharField(source="site.name", read_only=True)
    employee_name = serializers.CharField(source="employee.username", read_only=True, allow_null=True)

    class Meta:
        model = Visit
        fields = "__all__"
        read_only_fields = ["employee"]


class CustomerSerializer(serializers.ModelSerializer):
    visit_count = serializers.SerializerMethodField()
    sites_visited = serializers.SerializerMethodField()
    booked_homes = serializers.SerializerMethodField()
    visits = VisitSerializer(many=True, read_only=True)

    class Meta:
        model = Customer
        fields = "__all__"
        read_only_fields = ["created_by"]

    def get_visit_count(self, obj):
        return obj.visits.count()

    def get_sites_visited(self, obj):
        return ", ".join(sorted({v.site.name for v in obj.visits.all()}))

    def get_booked_homes(self, obj):
        return [f"{booking.site.name} · {booking.unit.unit_no}" for booking in obj.bookings.all()]


class BookingSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="customer.name", read_only=True)
    site_name = serializers.CharField(source="site.name", read_only=True)
    unit_label = serializers.CharField(source="unit.__str__", read_only=True)
    collected = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    dues = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    next_installment_date = serializers.SerializerMethodField()

    class Meta:
        model = Booking
        fields = "__all__"
        read_only_fields = ["site", "created_by"]

    def get_next_installment_date(self, obj):
        item = obj.installments.filter(amount__gt=F("paid_amount")).order_by("due_date", "id").first()
        return item.due_date if item else None


class InstallmentSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source="booking.customer.name", read_only=True)
    unit_label = serializers.CharField(source="booking.unit.__str__", read_only=True)
    remaining = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)

    class Meta:
        model = Installment
        fields = "__all__"
        read_only_fields = ["paid_amount"]


class TransactionSerializer(serializers.ModelSerializer):
    site_name = serializers.CharField(source="site.name", read_only=True)
    created_by_name = serializers.CharField(source="created_by.username", read_only=True, allow_null=True)

    class Meta:
        model = Transaction
        fields = "__all__"
        read_only_fields = ["status", "created_by", "approved_by"]


class CashHandoverSerializer(serializers.ModelSerializer):
    site_name = serializers.CharField(source="site.name", read_only=True)
    manager_name = serializers.CharField(source="manager.get_full_name", read_only=True, allow_null=True)
    collection_count = serializers.SerializerMethodField()
    total_collected = serializers.SerializerMethodField()
    customer_name = serializers.CharField(source="booking.customer.name", read_only=True, allow_null=True)
    customer_phone = serializers.CharField(source="booking.customer.phone", read_only=True, allow_null=True)
    unit_label = serializers.CharField(source="booking.unit.__str__", read_only=True, allow_null=True)
    booking_label = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(source="created_by.username", read_only=True, allow_null=True)
    manager_received_by_name = serializers.CharField(source="manager_received_by.username", read_only=True, allow_null=True)
    owner_received_by_name = serializers.CharField(source="owner_received_by.username", read_only=True, allow_null=True)

    class Meta:
        model = CashHandover
        fields = "__all__"
        read_only_fields = ["status", "created_by", "source_handovers", "manager_received_by", "manager_received_at",
                            "owner_received_by", "owner_received_at", "transaction", "created_at"]

    def get_booking_label(self, obj):
        if obj.booking_id:
            return f"{obj.booking.customer.name} · {obj.booking.site.name} · {obj.booking.unit}"
        return f"{obj.collections.count()} customer payments"

    def get_total_collected(self, obj):
        if obj.source_handovers.exists():
            return obj.source_handovers.aggregate(total=Sum("amount"))["total"] or 0
        return obj.collections.aggregate(total=Sum("amount"))["total"] or 0

    def get_collection_count(self, obj):
        if obj.source_handovers.exists():
            return obj.source_handovers.count()
        return obj.collections.count()

    def validate_amount(self, value):
        if value < 0:
            raise serializers.ValidationError("The handover amount cannot be negative.")
        return value


class CashCollectionSerializer(serializers.ModelSerializer):
    site_name = serializers.CharField(source="site.name", read_only=True)
    customer_name = serializers.CharField(source="booking.customer.name", read_only=True)
    customer_phone = serializers.CharField(source="booking.customer.phone", read_only=True)
    unit_label = serializers.CharField(source="booking.unit.__str__", read_only=True)
    created_by_name = serializers.CharField(source="created_by.get_full_name", read_only=True)
    handover_status = serializers.CharField(source="handover.status", read_only=True, allow_null=True)

    class Meta:
        model = CashCollection
        fields = "__all__"
        read_only_fields = ["site", "created_by", "handover", "transaction", "created_at"]

    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Enter an amount greater than ₹0.")
        return value
