from decimal import Decimal, ROUND_HALF_UP

from django.utils import timezone

from .models import Promo, Service


def cart_summary(session):
    ids = session.get('cart_service_ids', [])
    by_id = {service.pk: service for service in Service.objects.filter(pk__in=ids, is_active=True)}
    services = [by_id[pk] for pk in dict.fromkeys(ids) if pk in by_id]
    subtotal = sum((service.price for service in services), Decimal('0.00'))
    today = timezone.localdate()
    promo = Promo.objects.filter(
        code__iexact=session.get('cart_promo', ''),
        is_active=True, valid_from__lte=today, valid_to__gte=today,
        discount_percent__gte=1, discount_percent__lte=100,
    ).first()
    discount = Decimal('0.00')
    if promo:
        discount = (subtotal * promo.discount_percent / 100).quantize(
            Decimal('0.01'), rounding=ROUND_HALF_UP)
    return {'services': services, 'subtotal': subtotal, 'discount': discount,
            'total': subtotal - discount, 'promo': promo}
