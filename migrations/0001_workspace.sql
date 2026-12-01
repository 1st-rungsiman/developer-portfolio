CREATE TABLE v4_workspaces (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  csrf TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin','manager','staff','viewer')),
  expires_at INTEGER NOT NULL
);
CREATE INDEX v4_workspace_expiry ON v4_workspaces(expires_at);

CREATE TABLE v4_departments (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (workspace_id,id),
  UNIQUE (workspace_id,name)
);
CREATE TABLE v4_members (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  department_id TEXT,
  role TEXT NOT NULL CHECK(role IN ('admin','manager','staff','viewer')),
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (workspace_id,id),
  FOREIGN KEY (workspace_id,department_id) REFERENCES v4_departments(workspace_id,id)
);
CREATE TABLE v4_audit (
  id INTEGER PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  record_id TEXT NOT NULL,
  occurred_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX v4_audit_workspace ON v4_audit(workspace_id,id DESC);
CREATE TABLE v4_notifications (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  message_key TEXT NOT NULL,
  read_at INTEGER,
  PRIMARY KEY (workspace_id,id)
);
CREATE TABLE v4_master_data (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (workspace_id,id),
  UNIQUE (workspace_id,name)
);
CREATE TABLE v4_rate_limits (
  scope TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (scope,bucket)
);
CREATE INDEX v4_rate_expiry ON v4_rate_limits(bucket);
