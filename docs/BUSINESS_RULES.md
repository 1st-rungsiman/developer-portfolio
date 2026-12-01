# Demo workspace rules

Each workspace starts with two departments and four sample users. The role
selector changes the active workspace's simulated role. The API enforces
permissions based on the stored role. User-management rows represent demo
directory data and are independent of the role selector.

Department and master data names are unique within a workspace. Members can
reference a department in that same workspace. Department deletion fails
while a member still references it. Directory mutations require the current
record version and are recorded in the audit trail.

## Finance

Store Thai baht amounts as integer satang. Drafts may be edited or deleted.
Staff can submit. Manager and Admin approve, post, reverse, and record
payment allocations. Posting changes the journal state atomically. A posted
transfer is a single journal entry with distinct source and destination
accounts. Reversal posts a linked entry with inverse account effects.
Payment records reconcile an existing posted entry and do not add another
ledger entry. Their sum cannot exceed the journal amount. Budget reports
compare posted spending against the configured monthly limit.

## Inventory

Products have workspace-unique, case-insensitive SKUs. Each movement
represents both sides of a stock transfer. A database trigger rejects
movements that would make source inventory negative. Count reconciliation
uses the latest movement sequence at the selected warehouse. Adjustments
and counts require Manager or Admin. Stock cards retain movement history.

## Approvals

Submission uses the highest matching minimum amount in the active workflow
version. Rules for the requester's own role are excluded. Each stage can
contain parallel tasks. The next stage activates once the current tasks
finish. A request owner cannot approve their own request. One acting role can
decide at most once per submission, including delegated decisions. Returning
a request allows edits and resubmission, which takes a new snapshot. SLA time
starts as each task activates.

## Service desk

Impact and urgency combine to determine priority from P1 to P4. The SLA
clock starts when a ticket opens or reopens. Incidents and bugs require
root cause and resolution text. Service requests require resolution text.
Resolution history survives reopening. Internal notes are visible to
managers and the assigned team member role. Ticket and article deletion
uses soft deletion.

## API management

Aliases select a fixed internal handler. The inventory handler counts the
workspace's products. The webhook simulator accepts predefined events and
scenarios. A temporary failure produces 503, then accepts an eligible retry.
Each failed attempt can produce only one child attempt. Retries keep the
correlation ID and revalidate the stored normalized payload.
