export interface FiscalYear {
  id: number;
  label: string;
  start_date: string;
  end_date: string;
  is_closed?: boolean;
}

export interface Company {
  id: number;
  name: string;
  type: "parent" | "subsidiary" | string;
  sector?: string;
  status?: string;
  founded_on?: string;
  capital_allocated?: string;
}

export interface Participant {
  id: number;
  full_name: string;
  name?: string;
  kind?: string;
  role_type?: string;
  phone?: string;
  status?: string;
  capital_balance?: string;
  capital_ratio?: string | number;
  effort_share?: string | number;
}

export interface CapitalOverview {
  pool_balance: string;
  allocated_balance: string;
  unallocated_balance: string;
  movements: Record<string, unknown>[];
  allocations: Record<string, unknown>[];
  subsidiaries: Record<string, unknown>[];
}

export interface BudgetSummary {
  id: number;
  subsidiary: number;
  subsidiary_name?: string;
  fiscal_year_label?: string;
  status: string;
  net_result?: string;
}

export interface AuditLogEntry {
  id: number;
  at: string;
  actor: string;
  action: string;
  object_type: string;
  object_id: number | string;
  reason?: string;
  decision_ref?: string;
  old_value?: unknown;
  new_value?: unknown;
}

export interface RuleSetting {
  id: number;
  key: string;
  value: unknown;
  version: number;
  effective_from: string;
}
