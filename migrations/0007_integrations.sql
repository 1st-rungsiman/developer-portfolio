CREATE TABLE v4_integration_endpoints (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  target TEXT NOT NULL CHECK(target IN ('health','inventory','webhook')),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
  archived_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,id),
  UNIQUE(workspace_id,name)
);
CREATE TABLE v4_integration_runs (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  endpoint_id TEXT NOT NULL,
  target TEXT NOT NULL CHECK(target IN ('health','inventory','webhook')),
  correlation_id TEXT NOT NULL,
  parent_id TEXT,
  attempt INTEGER NOT NULL CHECK(attempt BETWEEN 1 AND 3),
  status INTEGER NOT NULL CHECK(status BETWEEN 100 AND 599),
  latency_ms INTEGER NOT NULL CHECK(latency_ms>=0),
  request_json TEXT NOT NULL CHECK(json_valid(request_json)),
  response_json TEXT NOT NULL CHECK(json_valid(response_json)),
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(workspace_id,id),
  UNIQUE(workspace_id,correlation_id,attempt),
  UNIQUE(workspace_id,parent_id),
  FOREIGN KEY(workspace_id,endpoint_id) REFERENCES v4_integration_endpoints(workspace_id,id),
  FOREIGN KEY(workspace_id,parent_id) REFERENCES v4_integration_runs(workspace_id,id)
);
CREATE INDEX v4_integration_history ON v4_integration_runs(workspace_id,created_at DESC,id);
