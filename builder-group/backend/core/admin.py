from django.contrib import admin
from . import models

for m in (models.Site, models.Profile, models.Property, models.Customer, models.Visit,
          models.Booking, models.Installment, models.Transaction, models.CashHandover, models.CashCollection):
    admin.site.register(m)
