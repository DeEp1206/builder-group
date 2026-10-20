from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0012_visit_next_followup_period_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="installment",
            name="is_delayed",
            field=models.BooleanField(default=False),
        ),
    ]
