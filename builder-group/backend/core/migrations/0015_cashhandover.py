import datetime
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0014_customer_created_by"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="CashHandover",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("date", models.DateField(default=datetime.date.today)),
                ("amount", models.DecimalField(decimal_places=2, max_digits=14)),
                ("method", models.CharField(choices=[("cash", "Cash"), ("bank", "Bank"), ("upi", "UPI"), ("cheque", "Cheque")], default="cash", max_length=10)),
                ("notes", models.CharField(blank=True, max_length=255)),
                ("status", models.CharField(choices=[("pending_manager", "Waiting for manager"), ("with_manager", "Received by manager"), ("pending_owner", "Waiting for owner"), ("complete", "Received by owner")], default="pending_manager", max_length=20)),
                ("manager_received_at", models.DateTimeField(blank=True, null=True)),
                ("owner_received_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("booking", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="cash_handovers", to="core.booking")),
                ("created_by", models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="cash_handovers_created", to=settings.AUTH_USER_MODEL)),
                ("manager_received_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="cash_handovers_received_as_manager", to=settings.AUTH_USER_MODEL)),
                ("owner_received_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="cash_handovers_received_as_owner", to=settings.AUTH_USER_MODEL)),
                ("site", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="cash_handovers", to="core.site")),
                ("transaction", models.OneToOneField(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="cash_handover", to="core.transaction")),
            ],
            options={"ordering": ["-date", "-id"]},
        ),
    ]
