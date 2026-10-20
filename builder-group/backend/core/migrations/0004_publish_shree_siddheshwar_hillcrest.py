from django.db import migrations


def publish_hillcrest(apps, schema_editor):
    Site = apps.get_model("core", "Site")
    Site.objects.update_or_create(
        name="Shree Siddheshwar Hillcrest",
        defaults={
            "address": "Shree Siddheshwar Hillcrest, Opp. SSV-3 School, Near Bhavan's Party Plot, Bapod, Vadodara, Gujarat",
            "city": "Vadodara",
            "project_type": "flats",
            "description": "A residential and retail development by N K Campus in Bapod, Vadodara, offering shops and 1 and 2 BHK flats. The brochure highlights landscaped gardens, a children's play area, fire safety and a secured entrance.",
            "contact_phone": "+91 95120 02425",
            "cover_image": "/images/shree-siddheshwar-hillcrest-cover.jpg",
            "brochure_url": "/brochures/shree-siddheshwar-hillcrest.pdf",
            "map_url": "https://www.google.com/maps/search/?api=1&query=Shree%20Siddheshwar%20Hillcrest%2C%20Opp.%20SSV-3%20School%2C%20Bapod%2C%20Vadodara",
            "amenities": [
                "Shops", "1 BHK flats", "2 BHK flats", "Landscape garden",
                "Children's play area", "Fire safety", "Secured entrance cabin",
                "Earthquake-resistant RCC structure", "Vitrified flooring",
                "Lift with power backup",
            ],
            "published": True,
            "status": "active",
        },
    )


class Migration(migrations.Migration):
    dependencies = [("core", "0003_site_amenities_site_brochure_url_site_contact_phone_and_more")]
    operations = [migrations.RunPython(publish_hillcrest, migrations.RunPython.noop)]
