from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0007_visit_period"),
    ]

    operations = [
        migrations.AddField(
            model_name="visit",
            name="followup_on",
            field=models.DateField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name="visit",
            name="followup_result",
            field=models.CharField(
                blank=True,
                choices=[("", "Not recorded"), ("contacted", "Contacted"), ("no_answer", "No answer"), ("follow_up_required", "Follow-up required"), ("not_interested", "Not interested"), ("booked", "Booked")],
                default="",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="visit",
            name="followup_details",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="visit",
            name="not_interested_reason",
            field=models.CharField(
                blank=True,
                choices=[("", "Not specified"), ("better_deal_elsewhere", "Got a better deal elsewhere"), ("price", "Price issue"), ("location", "Location"), ("unit_or_layout", "Unit type or layout"), ("financing", "Financing issue"), ("timing", "Timing"), ("purchased_elsewhere", "Purchased elsewhere"), ("other", "Other")],
                default="",
                max_length=24,
            ),
        ),
    ]
