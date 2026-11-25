"""Distributions application."""

from django.apps import AppConfig


class DistributionsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.distributions"

    def ready(self) -> None:
        from . import services  # noqa: F401
