CREATE TABLE v4_approval_types (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,id),
  UNIQUE(workspace_id,name)
);
CREATE TABLE v4_approval_rules (
  workspace_id TEXT NOT NULL,
  type_id TEXT NOT NULL,
  workflow_version INTEGER NOT NULL,
  minimum_minor INTEGER NOT NULL CHECK(minimum_minor>=0),
  position INTEGER NOT NULL CHECK(position>=1),
  role TEXT NOT NULL CHECK(role IN ('admin','manager','staff')),
  sla_hours INTEGER NOT NULL CHECK(sla_hours BETWEEN 1 AND 720),
  PRIMARY KEY(workspace_id,type_id,workflow_version,minimum_minor,role),
  FOREIGN KEY(workspace_id,type_id) REFERENCES v4_approval_types(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE v4_approval_requests (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  type_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK(amount_minor>=0 AND typeof(amount_minor)='integer'),
  requester TEXT NOT NULL CHECK(requester IN ('admin','manager','staff')),
  state TEXT NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','submitted','returned','approved','rejected','cancelled')),
  version INTEGER NOT NULL DEFAULT 1,
  revision INTEGER NOT NULL DEFAULT 0,
  workflow_version INTEGER,
  submitted_at INTEGER,
  closed_at INTEGER,
  PRIMARY KEY(workspace_id,id),
  FOREIGN KEY(workspace_id,type_id) REFERENCES v4_approval_types(workspace_id,id)
);
CREATE INDEX v4_approval_request_state ON v4_approval_requests(workspace_id,state,requester);
CREATE TABLE v4_approval_tasks (
  workspace_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','manager','staff')),
  position INTEGER NOT NULL,
  sla_hours INTEGER NOT NULL,
  activated_at INTEGER,
  decided_by TEXT,
  decided_at INTEGER,
  PRIMARY KEY(workspace_id,request_id,revision,role),
  UNIQUE(workspace_id,request_id,revision,decided_by),
  FOREIGN KEY(workspace_id,request_id) REFERENCES v4_approval_requests(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE v4_approval_events (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  note TEXT NOT NULL,
  occurred_at INTEGER NOT NULL DEFAULT(unixepoch()),
  FOREIGN KEY(workspace_id,request_id) REFERENCES v4_approval_requests(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX v4_approval_events_request ON v4_approval_events(workspace_id,request_id,sequence);
CREATE TABLE v4_approval_delegations (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('admin','manager','staff')),
  delegate TEXT NOT NULL CHECK(delegate IN ('admin','manager','staff')),
  expires_at INTEGER NOT NULL,
  CHECK(role<>delegate),
  PRIMARY KEY(workspace_id,role)
);
