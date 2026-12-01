CREATE TABLE v4_finance_accounts (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (workspace_id,id),
  UNIQUE (workspace_id,name)
);
CREATE TABLE v4_finance_categories (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (workspace_id,id),
  UNIQUE (workspace_id,name)
);
CREATE TABLE v4_finance_budgets (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  department_id TEXT NOT NULL,
  period TEXT NOT NULL,
  limit_minor INTEGER NOT NULL CHECK(limit_minor BETWEEN 1 AND 100000000000),
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,id),
  UNIQUE(workspace_id,category_id,department_id,period),
  FOREIGN KEY(workspace_id,category_id) REFERENCES v4_finance_categories(workspace_id,id),
  FOREIGN KEY(workspace_id,department_id) REFERENCES v4_departments(workspace_id,id)
);
CREATE TABLE v4_finance_transactions (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  memo TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor BETWEEN 1 AND 100000000000),
  source_id TEXT,
  destination_id TEXT,
  category_id TEXT,
  department_id TEXT,
  payment_reference TEXT,
  state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','submitted','approved','posted')),
  version INTEGER NOT NULL DEFAULT 1,
  accounting_date TEXT NOT NULL,
  posted_at INTEGER,
  reverses_id TEXT,
  PRIMARY KEY(workspace_id,id),
  UNIQUE(workspace_id,reverses_id),
  CHECK(source_id IS NOT NULL OR destination_id IS NOT NULL),
  CHECK(source_id IS NULL OR destination_id IS NULL OR source_id<>destination_id),
  CHECK((source_id IS NOT NULL AND destination_id IS NOT NULL AND category_id IS NULL) OR
        ((source_id IS NULL OR destination_id IS NULL) AND category_id IS NOT NULL)),
  CHECK((state='posted')=(posted_at IS NOT NULL)),
  FOREIGN KEY(workspace_id,source_id) REFERENCES v4_finance_accounts(workspace_id,id),
  FOREIGN KEY(workspace_id,destination_id) REFERENCES v4_finance_accounts(workspace_id,id),
  FOREIGN KEY(workspace_id,category_id) REFERENCES v4_finance_categories(workspace_id,id),
  FOREIGN KEY(workspace_id,department_id) REFERENCES v4_departments(workspace_id,id),
  FOREIGN KEY(workspace_id,reverses_id) REFERENCES v4_finance_transactions(workspace_id,id)
);
CREATE INDEX v4_finance_date ON v4_finance_transactions(workspace_id,accounting_date DESC,id);
CREATE INDEX v4_finance_source ON v4_finance_transactions(workspace_id,source_id);
CREATE INDEX v4_finance_destination ON v4_finance_transactions(workspace_id,destination_id);
CREATE INDEX v4_finance_budget_usage ON v4_finance_transactions(workspace_id,category_id,department_id,accounting_date);
CREATE TRIGGER v4_finance_immutable BEFORE UPDATE ON v4_finance_transactions
WHEN OLD.state='posted'
BEGIN
  SELECT RAISE(ABORT,'posted transaction is immutable');
END;
