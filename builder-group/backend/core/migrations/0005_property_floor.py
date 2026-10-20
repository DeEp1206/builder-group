from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("core", "0004_publish_shree_siddheshwar_hillcrest")]
    operations = [
        migrations.AddField(
            model_name="property",
            name="floor",
            field=models.CharField(blank=True, max_length=20),
        ),
    ]
