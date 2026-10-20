from rest_framework import serializers
from django.db.models import F

from .models import Booking, Customer, Installment, Property, Site, Transaction, Visit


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
