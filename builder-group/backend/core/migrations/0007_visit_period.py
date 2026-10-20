from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0006_brochure_property_inventory"),
    ]

    operations = [
        migrations.AddField(
            model_name="visit",
            name="visit_period",
            field=models.CharField(
                blank=True,
                choices=[("", "Not set"), ("morning", "Morning"), ("afternoon", "Afternoon"), ("evening", "Evening")],
                default="",
                max_length=12,
            ),
        ),
    ]
