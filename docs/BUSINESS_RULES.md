# Demo workspace rules

Each workspace starts with two departments and four sample users. The role
selector changes the active workspace's simulated role. The API enforces
permissions based on the stored role. User-management rows represent demo
directory data and are independent of the role selector.

Department and master data names are unique within a workspace. Members can
reference a department in that same workspace. Department deletion fails
while a member still references it. Directory mutations require the current
record version and are recorded in the audit trail.
