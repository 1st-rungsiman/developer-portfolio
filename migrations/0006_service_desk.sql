CREATE TABLE v4_desk_sla (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  priority INTEGER NOT NULL CHECK(priority BETWEEN 1 AND 4),
  resolution_hours INTEGER NOT NULL CHECK(resolution_hours BETWEEN 1 AND 720),
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,priority)
);
CREATE TABLE v4_desk_tickets (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('incident','service_request','bug')),
  impact INTEGER NOT NULL CHECK(impact BETWEEN 1 AND 3),
  urgency INTEGER NOT NULL CHECK(urgency BETWEEN 1 AND 3),
  priority INTEGER GENERATED ALWAYS AS (CASE WHEN impact+urgency=6 THEN 1 WHEN impact+urgency>=5 THEN 2 WHEN impact+urgency>=4 THEN 3 ELSE 4 END) STORED,
  assignee_id TEXT,
  requester TEXT NOT NULL CHECK(requester IN ('admin','manager','staff')),
  state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','in_progress','resolved','closed')),
  root_cause TEXT,
  resolution TEXT,
  opened_at INTEGER NOT NULL DEFAULT(unixepoch()),
  due_at INTEGER NOT NULL,
  resolved_at INTEGER,
  reopen_count INTEGER NOT NULL DEFAULT 0,
  deleted_at INTEGER,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,id),
  FOREIGN KEY(workspace_id,assignee_id) REFERENCES v4_members(workspace_id,id),
  CHECK(state NOT IN ('resolved','closed') OR (length(trim(resolution))>0 AND resolution IS NOT NULL AND resolved_at IS NOT NULL)),
  CHECK(state NOT IN ('resolved','closed') OR kind='service_request' OR (length(trim(root_cause))>0 AND root_cause IS NOT NULL))
);
CREATE INDEX v4_desk_ticket_queue ON v4_desk_tickets(workspace_id,deleted_at,state,priority,opened_at DESC);
CREATE TABLE v4_desk_comments (
  workspace_id TEXT NOT NULL,
  ticket_id TEXT NOT NULL,
  id TEXT NOT NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL,
  private INTEGER NOT NULL CHECK(private IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  PRIMARY KEY(workspace_id,ticket_id,id),
  FOREIGN KEY(workspace_id,ticket_id) REFERENCES v4_desk_tickets(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE v4_desk_articles (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted_at INTEGER,
  PRIMARY KEY(workspace_id,id)
);
CREATE INDEX v4_desk_article_list ON v4_desk_articles(workspace_id,deleted_at,title);
CREATE TABLE v4_desk_history (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id TEXT NOT NULL,
  ticket_id TEXT NOT NULL,
  state TEXT NOT NULL,
  resolution TEXT,
  root_cause TEXT,
  changed_at INTEGER NOT NULL DEFAULT(unixepoch()),
  FOREIGN KEY(workspace_id,ticket_id) REFERENCES v4_desk_tickets(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX v4_desk_history_ticket ON v4_desk_history(workspace_id,ticket_id,sequence DESC);
CREATE TRIGGER v4_desk_state_history AFTER UPDATE OF state ON v4_desk_tickets
WHEN OLD.state<>NEW.state
BEGIN
  INSERT INTO v4_desk_history(workspace_id,ticket_id,state,resolution,root_cause)
    VALUES(NEW.workspace_id,NEW.id,NEW.state,NEW.resolution,NEW.root_cause);
END;
