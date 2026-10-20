from datetime import date, timedelta

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand

from core.models import Customer, Profile, Property, Role, Site, Transaction, Visit


class Command(BaseCommand):
    help = "Creates demo sites, units and one login per role (password: demo12345)"

    def handle(self, *args, **opts):
        sites = []
        for name, kind in [("Sayaji Heights", "flats"), ("Akota Arcade", "shops"), ("Waghodia Greens", "plots")]:
            s, _ = Site.objects.get_or_create(name=name, defaults={
                "project_type": kind, "progress_percent": 40, "budget": 25000000,
                "manager_name": "Site Manager", "manager_phone": "9000000000"})
            sites.append(s)
            for i in range(1, 7):
                Property.objects.get_or_create(site=s, unit_no=f"A-{100 + i}", defaults={
                    "kind": {"flats": "flat", "shops": "shop", "plots": "plot"}[kind],
                    "area_sqft": 900, "list_price": 4500000 + i * 100000})

        owner, made = User.objects.get_or_create(username="owner", defaults={"is_superuser": True, "is_staff": True})
        if made:
            owner.set_password("demo12345"); owner.save()
        for username, role, site_list in [("manager", Role.MANAGER, sites[:2]),
                                          ("sales", Role.SALES, sites[:2]),
                                          ("accounts", Role.ACCOUNTS, sites)]:
            u, made = User.objects.get_or_create(username=username)
            if made:
                u.set_password("demo12345"); u.save()
            p, _ = Profile.objects.get_or_create(user=u, defaults={"role": role})
            p.sites.set(site_list)

        c, _ = Customer.objects.get_or_create(phone="9811111111", defaults={"name": "Rajesh Patel"})
        Visit.objects.get_or_create(customer=c, site=sites[0], visited_on=date.today(), defaults={
            "employee": User.objects.get(username="sales"), "status": "followup",
            "next_followup": date.today() - timedelta(days=1), "budget": 5000000})
        if not Transaction.objects.exists():
            Transaction.objects.create(site=sites[0], kind="out", category="Cement", amount=85000, created_by=owner)
        self.stdout.write(self.style.SUCCESS("Demo data ready. Logins: owner / manager / sales / accounts, password demo12345"))
