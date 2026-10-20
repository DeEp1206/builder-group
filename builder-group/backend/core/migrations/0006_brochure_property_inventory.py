from django.db import migrations


def add_brochure_inventory(apps, schema_editor):
    Site = apps.get_model("core", "Site")
    Property = apps.get_model("core", "Property")

    highness = Site.objects.get(name="Shree Siddheshwar Highness")
    hillcrest = Site.objects.get(name="Shree Siddheshwar Hillcrest")

    def add(site, floor, unit_no, kind="flat", area_sqft=0):
        Property.objects.get_or_create(
            site=site,
            unit_no=unit_no,
            defaults={
                "floor": floor,
                "kind": kind,
                "area_sqft": area_sqft,
                "list_price": 0,
                "status": "available",
            },
        )

    # Highness brochure: shops 01–46 on the ground-floor schedule.
    shop_areas = [
        223, 220, 220, 259, 259, 220, 220, 223, 223, 220, 220, 259,
        269, 217, 217, 217, 328, 217, 217, 217, 223, 220, 220, 259,
        259, 220, 220, 223, 223, 220, 220, 259, 259, 217, 217, 223,
        298, 298, 292, 217, 217, 217, 328, 217, 217, 217,
    ]
    for number, area in enumerate(shop_areas, start=1):
        add(highness, "Ground", f"Shop {number:02d}", "shop", area)

    # Six Highness towers show four apartments per floor on floors 1–12.
    # Tower prefixes keep the repeated brochure flat numbers unique.
    for tower in "ABCDEF":
        for floor_no in range(1, 13):
            floor = f"{floor_no}{'st' if floor_no == 1 else 'nd' if floor_no == 2 else 'rd' if floor_no == 3 else 'th'}"
            for flat_no in range(1, 5):
                number = floor_no * 100 + flat_no
                add(highness, floor, f"{tower}-{number}", "flat", 866)
        # The 13th-floor plan shows two 4 BHK penthouses in each tower.
        for number in (1301, 1302):
            add(highness, "13th", f"{tower}-{number}", "flat", 1181)

    # Hillcrest brochure: 21 ground-floor shops.
    for number in range(1, 22):
        add(hillcrest, "Ground", f"Shop {number:02d}", "shop")

    # The 1st–6th floor plan shows four units in each of cores A–O.
    cores = "ABCDEFGHIJKLMNO"
    for floor_no in range(1, 7):
        floor = f"{floor_no}{'st' if floor_no == 1 else 'nd' if floor_no == 2 else 'rd' if floor_no == 3 else 'th'}"
        for core in cores:
            for flat_no in range(1, 5):
                number = floor_no * 100 + flat_no
                add(hillcrest, floor, f"{core}-{number}")

    # The 7th-floor drawing shows two units in cores A–D, J–K and L–O,
    # and four units in cores E–I.
    two_unit_cores = "ABCDJKLOMN"  # A-D, J-K, L-O
    for core in two_unit_cores:
        for flat_no in (1, 2):
            add(hillcrest, "7th", f"{core}-{700 + flat_no}")
    for core in "EFGHI":
        for flat_no in range(1, 5):
            add(hillcrest, "7th", f"{core}-{700 + flat_no}")


class Migration(migrations.Migration):
    dependencies = [("core", "0005_property_floor")]
    operations = [migrations.RunPython(add_brochure_inventory, migrations.RunPython.noop)]
