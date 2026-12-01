CREATE TABLE v4_finance_payments (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  transaction_id TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK(typeof(amount_minor)='integer' AND amount_minor BETWEEN 1 AND 100000000000),
  reference TEXT NOT NULL,
  paid_on TEXT NOT NULL,
  PRIMARY KEY(workspace_id,id),
  UNIQUE(workspace_id,transaction_id,reference),
  FOREIGN KEY(workspace_id,transaction_id) REFERENCES v4_finance_transactions(workspace_id,id)
);
