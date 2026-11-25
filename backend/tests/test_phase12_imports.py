"""Phase 12 tests: 2025 migration import_batch, atomic rollback, and idempotency."""

from decimal import Decimal
from io import StringIO
from pathlib import Path

import pytest
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command

from apps.assets.models import Asset
from apps.budgets.models import Budget, CompanyResult
from apps.capital.models import CapitalOperation
from apps.capital.services import get_pool_balance, get_total_allocated_balance
from apps.companies.models import Company, Participation
from apps.distributions.models import Distribution, Entitlement
from apps.imports.exceptions import ImportValidationError
from apps.imports.models import ImportBatch
from apps.imports.services import import_migration_2025_file, import_migration_2025_payload
from apps.zakat.models import ZakatCalculation, ZakatCarryover

User = get_user_model()


@pytest.mark.django_db
class TestMigrationFrom2025:
    """Test W2 migration from 2025: successful import, unbalanced rollback, and idempotency."""

    def test_successful_sample_migration_from_2025_and_all_checks_green(self) -> None:
        """Importing docs/samples/migration_2025_sample.json populates opening balances."""
        admin = User.objects.create_user(username="admin_imp", is_staff=True, is_superuser=True)
        sample_path = Path(settings.ROOT_DIR) / "docs" / "samples" / "migration_2025_sample.json"
        assert sample_path.exists()

        batch = import_migration_2025_file(
            file_path=sample_path,
            imported_by=admin,
        )
        assert batch.status == ImportBatch.Status.COMPLETED
        assert batch.row_count > 0

        assert Company.objects.filter(type=Company.CompanyType.PARENT).count() == 1
        assert Company.objects.filter(type=Company.CompanyType.SUBSIDIARY).count() == 4

        assert CapitalOperation.objects.count() == 1
        op = CapitalOperation.objects.first()
        assert op is not None
        assert op.kind == CapitalOperation.Kind.OPENING_BALANCE
        assert str(op.effective_on) == "2026-01-01"
        assert get_pool_balance() == Decimal("2000000.00")
        assert get_total_allocated_balance() == Decimal("2000000.00")

        assert Asset.objects.count() == 2

        # 2025 results, distributions, entitlements, and zakat imported as final approved records
        assert Budget.objects.filter(fiscal_year__label="2025", status="approved").count() == 4
        assert CompanyResult.objects.filter(budget__fiscal_year__label="2025").count() == 4
        assert Distribution.objects.filter(status="approved").count() == 4
        assert Entitlement.objects.count() >= 2
        assert ZakatCalculation.objects.filter(status="approved").count() >= 2
        assert ZakatCarryover.objects.count() == 1

        batch_dup = import_migration_2025_file(
            file_path=sample_path,
            imported_by=admin,
        )
        assert batch_dup.pk == batch.pk
        assert CapitalOperation.objects.count() == 1

        for cmd in (
            "check_capital_balance",
            "check_effort_ratios",
            "check_budget_equation",
            "check_distribution_sum",
            "check_entitlement_limits",
            "check_approver_separation",
        ):
            out = StringIO()
            call_command(cmd, stdout=out)
            assert "OK" in out.getvalue()

    def test_unbalanced_import_is_rejected_and_rolled_back_completely(self) -> None:
        """If capital_balance or effort_ratios fail during import, the transaction rolls back."""
        admin = User.objects.create_user(username="admin_fail", is_staff=True, is_superuser=True)

        bad_payload = {
            "batch_key": "BAD-IMPORT-2025",
            "parent_company": {
                "name": "GROUP KDS Holding",
                "founded_on": "2025-01-01",
                "sector": "Holding",
            },
            "subsidiaries": [
                {
                    "name": "KDS",
                    "founded_on": "2025-01-01",
                    "sector": "Tech",
                    "effort_share": "0.65",
                    "money_share": "0.35",
                }
            ],
            "participants": [
                {
                    "code": "P1",
                    "full_name": "شريك 1",
                    "kind": "effort_and_money",
                    "started_on": "2025-01-01",
                    "opening_capital_2026": "500000.00",
                    "effort_ratios": [{"subsidiary": "KDS", "ratio": "1.00"}],
                }
            ],
            "opening_allocations_2026": [
                {"subsidiary": "KDS", "amount": "400000.00"},
            ],
            "assets": [],
            "results_2025": [],
            "zakat_2025": [],
        }

        with pytest.raises(ImportValidationError):
            import_migration_2025_payload(
                payload=bad_payload,
                file_name="bad.json",
                imported_by=admin,
            )

        assert Company.objects.count() == 0
        assert Participation.objects.count() == 0
        assert CapitalOperation.objects.count() == 0
        assert ImportBatch.objects.count() == 0
