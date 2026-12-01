CREATE TABLE v4_inventory_categories (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,id),
  UNIQUE(workspace_id,name)
);
CREATE TABLE v4_inventory_suppliers (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,id),
  UNIQUE(workspace_id,name)
);
CREATE TABLE v4_inventory_warehouses (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,id),
  UNIQUE(workspace_id,name)
);
CREATE TABLE v4_inventory_products (
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  sku TEXT NOT NULL COLLATE NOCASE,
  category_id TEXT NOT NULL,
  supplier_id TEXT,
  reorder_point INTEGER NOT NULL CHECK(reorder_point BETWEEN 0 AND 1000000),
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY(workspace_id,id),
  UNIQUE(workspace_id,sku),
  FOREIGN KEY(workspace_id,category_id) REFERENCES v4_inventory_categories(workspace_id,id),
  FOREIGN KEY(workspace_id,supplier_id) REFERENCES v4_inventory_suppliers(workspace_id,id)
);
CREATE TABLE v4_inventory_movements (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  workspace_id TEXT NOT NULL REFERENCES v4_workspaces(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('receipt','issue','transfer','adjustment','count')),
  from_id TEXT,
  to_id TEXT,
  quantity INTEGER NOT NULL CHECK(typeof(quantity)='integer' AND quantity BETWEEN 0 AND 500000000),
  counted_quantity INTEGER,
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT(unixepoch()),
  CHECK(from_id IS NOT NULL OR to_id IS NOT NULL),
  CHECK(from_id IS NULL OR to_id IS NULL OR from_id<>to_id),
  CHECK((kind='count')=(counted_quantity IS NOT NULL)),
  CHECK(kind='count' OR quantity>0),
  CHECK(kind<>'transfer' OR (from_id IS NOT NULL AND to_id IS NOT NULL)),
  CHECK(kind<>'receipt' OR (from_id IS NULL AND to_id IS NOT NULL)),
  CHECK(kind<>'issue' OR (from_id IS NOT NULL AND to_id IS NULL)),
  CHECK(kind NOT IN ('adjustment','count') OR (from_id IS NULL OR to_id IS NULL)),
  FOREIGN KEY(workspace_id,product_id) REFERENCES v4_inventory_products(workspace_id,id),
  FOREIGN KEY(workspace_id,from_id) REFERENCES v4_inventory_warehouses(workspace_id,id),
  FOREIGN KEY(workspace_id,to_id) REFERENCES v4_inventory_warehouses(workspace_id,id)
);
CREATE INDEX v4_inventory_product_movements ON v4_inventory_movements(workspace_id,product_id,sequence DESC);
CREATE TRIGGER v4_inventory_no_negative BEFORE INSERT ON v4_inventory_movements
WHEN NEW.from_id IS NOT NULL AND NEW.quantity > (
  SELECT COALESCE(SUM(CASE WHEN to_id=NEW.from_id THEN quantity ELSE -quantity END),0)
  FROM v4_inventory_movements
  WHERE workspace_id=NEW.workspace_id AND product_id=NEW.product_id AND (to_id=NEW.from_id OR from_id=NEW.from_id)
)
BEGIN
  SELECT RAISE(ABORT,'insufficient_stock');
END;
CREATE TRIGGER v4_inventory_no_edit BEFORE UPDATE ON v4_inventory_movements
BEGIN
  SELECT RAISE(ABORT,'movement is immutable');
END;
