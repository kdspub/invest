"""Core services: rule_set lookup/versioning, fiscal_year creation, and audit logging."""

import calendar
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any

from django.contrib.auth import get_user_model
from django.db import models, transaction
from django.db.models import Max
from django.utils import timezone

from .exceptions import RuleNotFoundError, SingleAdminConstraintError
from .models import AppUser, AuditLog, FiscalYear, RuleSet


@dataclass(frozen=True)
class ResolvedRule:
    """Value and metadata of the active rule on a given date."""

    key: str
    value: Any
    version: int
    effective_from: date
    rule_id: int


def get_rule(key: str, on_date: date) -> ResolvedRule:
    """Return the active rule value and its version where effective_from <= on_date.

    Raises RuleNotFoundError if no matching rule exists (e.g. missing nisab).
    """
    rule = (
        RuleSet.objects.filter(key=key, effective_from__lte=on_date)
        .order_by("-effective_from", "-version", "-id")
        .first()
    )
    if rule is None:
        raise RuleNotFoundError(
            f"الإعداد '{key}' غير مُعرَّف لتاريخ {on_date.isoformat()} أو ما قبله."
        )
    return ResolvedRule(
        key=rule.key,
        value=rule.value,
        version=rule.version,
        effective_from=rule.effective_from,
        rule_id=rule.pk,
    )


@transaction.atomic
def set_rule(
    *,
    key: str,
    value: Any,
    effective_from: date,
    created_by: Any = None,
    reason: str = "",
    decision_ref: str = "",
) -> RuleSet:
    """Append a new version of a rule in rule_set and record an audit log entry."""
    max_ver = RuleSet.objects.filter(key=key).aggregate(m=Max("version"))["m"] or 0
    next_version = max_ver + 1

    rule = RuleSet.objects.create(
        key=key,
        value=value,
        version=next_version,
        effective_from=effective_from,
        created_by=created_by,
    )
    audit(
        actor=created_by,
        action="set_rule",
        obj=rule,
        old=None,
        new={
            "key": key,
            "value": value,
            "version": next_version,
            "effective_from": effective_from.isoformat(),
        },
        reason=reason,
        decision_ref=decision_ref,
        effective_on=effective_from,
    )
    return rule


def _add_one_year(start: date) -> date:
    """Return the date exactly one year after start, handling Feb 29 safely."""
    next_year = start.year + 1
    try:
        return start.replace(year=next_year)
    except ValueError:
        # start was Feb 29 and next_year is not a leap year
        last_day = calendar.monthrange(next_year, start.month)[1]
        return date(next_year, start.month, last_day)


@transaction.atomic
def create_fiscal_year(
    *,
    year: int,
    label: str | None = None,
    created_by: Any = None,
    decision_ref: str = "",
) -> FiscalYear:
    """Create a FiscalYear using fiscal_year_start from rule_set and compute days_count."""
    probe_date = date(year, 1, 1)
    try:
        fy_start_rule = get_rule("fiscal_year_start", probe_date)
        month = int(fy_start_rule.value["month"])
        day = int(fy_start_rule.value["day"])
    except RuleNotFoundError:
        month, day = 1, 1

    start_date = date(year, month, day)
    end_date = _add_one_year(start_date) - timedelta(days=1)
    days_count = (end_date - start_date).days + 1
    fy_label = label or str(year)

    fy = FiscalYear.objects.create(
        label=fy_label,
        start_date=start_date,
        end_date=end_date,
        days_count=days_count,
        created_by=created_by,
        updated_by=created_by,
    )
    audit(
        actor=created_by,
        action="create_fiscal_year",
        obj=fy,
        old=None,
        new={
            "label": fy.label,
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "days_count": days_count,
        },
        reason="إنشاء سنة تجارية",
        decision_ref=decision_ref,
        effective_on=start_date,
    )
    return fy


def audit(
    *,
    actor: Any,
    action: str,
    obj: models.Model | str,
    old: Any = None,
    new: Any = None,
    reason: str = "",
    decision_ref: str = "",
    effective_on: date | None = None,
) -> AuditLog:
    """Write an append-only AuditLog record (must be called inside the active transaction)."""
    if isinstance(obj, models.Model):
        object_type = obj.__class__.__name__
        object_id = str(obj.pk)
    elif isinstance(obj, str) and ":" in obj:
        object_type, object_id = obj.split(":", 1)
    else:
        object_type = str(type(obj).__name__)
        object_id = str(obj)

    now = timezone.now()
    return AuditLog.objects.create(
        at=now,
        actor=actor,
        action=action,
        object_type=object_type,
        object_id=object_id,
        old_value=old,
        new_value=new,
        reason=reason,
        decision_ref=decision_ref,
        effective_on=effective_on,
        entered_at=now,
    )


@transaction.atomic
def create_app_user(
    *,
    username: str,
    password: str,
    role: str,
    person: Any = None,
    actor: Any = None,
) -> AppUser:
    """Create a Django User and linked AppUser profile enforcing the single-admin rule."""
    if role == AppUser.Role.ADMIN and AppUser.objects.filter(role=AppUser.Role.ADMIN).exists():
        raise SingleAdminConstraintError("لا يمكن إنشاء أكثر من مستخدم admin واحد في النظام.")

    User = get_user_model()
    is_admin = role == AppUser.Role.ADMIN
    user = User.objects.create_user(
        username=username,
        password=password,
        is_staff=is_admin,
        is_superuser=is_admin,
    )
    app_user = AppUser.objects.create(
        user=user,
        role=role,
        person=person,
        created_by=actor,
        updated_by=actor,
    )
    audit(
        actor=actor,
        action="create_app_user",
        obj=app_user,
        old=None,
        new={
            "username": username,
            "role": role,
            "person_id": getattr(person, "pk", None),
        },
        reason="إنشاء مستخدم نظام",
        effective_on=timezone.now().date(),
    )
    return app_user
