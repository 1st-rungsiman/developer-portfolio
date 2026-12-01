# Database relationships

```mermaid
erDiagram
    V4_WORKSPACES ||--o{ V4_DEPARTMENTS : owns
    V4_WORKSPACES ||--o{ V4_MEMBERS : owns
    V4_DEPARTMENTS o|--o{ V4_MEMBERS : groups
    V4_WORKSPACES ||--o{ V4_MASTER_DATA : owns
    V4_WORKSPACES ||--o{ V4_AUDIT : records
    V4_WORKSPACES ||--o{ V4_NOTIFICATIONS : receives
```

Department membership uses a composite workspace and department foreign key.
The existing `demo_records` data remains part of the legacy demo.

```mermaid
erDiagram
    V4_WORKSPACES ||--o{ V4_FINANCE_ACCOUNTS : owns
    V4_WORKSPACES ||--o{ V4_FINANCE_CATEGORIES : owns
    V4_FINANCE_ACCOUNTS o|--o{ V4_FINANCE_TRANSACTIONS : source
    V4_FINANCE_ACCOUNTS o|--o{ V4_FINANCE_TRANSACTIONS : destination
    V4_FINANCE_CATEGORIES o|--o{ V4_FINANCE_TRANSACTIONS : classifies
    V4_FINANCE_TRANSACTIONS ||--o{ V4_FINANCE_PAYMENTS : reconciles
    V4_FINANCE_CATEGORIES ||--o{ V4_FINANCE_BUDGETS : allocates
    V4_DEPARTMENTS ||--o{ V4_FINANCE_BUDGETS : owns
```

```mermaid
erDiagram
    V4_INVENTORY_CATEGORIES ||--o{ V4_INVENTORY_PRODUCTS : classifies
    V4_INVENTORY_SUPPLIERS o|--o{ V4_INVENTORY_PRODUCTS : supplies
    V4_INVENTORY_PRODUCTS ||--o{ V4_INVENTORY_MOVEMENTS : tracks
    V4_INVENTORY_WAREHOUSES o|--o{ V4_INVENTORY_MOVEMENTS : source
    V4_INVENTORY_WAREHOUSES o|--o{ V4_INVENTORY_MOVEMENTS : destination
```

```mermaid
erDiagram
    V4_APPROVAL_TYPES ||--o{ V4_APPROVAL_RULES : versions
    V4_APPROVAL_TYPES ||--o{ V4_APPROVAL_REQUESTS : classifies
    V4_APPROVAL_REQUESTS ||--o{ V4_APPROVAL_TASKS : assigns
    V4_APPROVAL_REQUESTS ||--o{ V4_APPROVAL_EVENTS : records
    V4_WORKSPACES ||--o{ V4_APPROVAL_DELEGATIONS : authorizes
```

```mermaid
stateDiagram-v2
    Draft --> Submitted: submit
    Submitted --> Returned: return
    Returned --> Submitted: resubmit
    Submitted --> Approved: all stages complete
    Submitted --> Rejected: reject
    Draft --> Cancelled: cancel
    Submitted --> Cancelled: cancel
    Returned --> Cancelled: cancel
```

```mermaid
erDiagram
    V4_WORKSPACES ||--o{ V4_DESK_SLA : configures
    V4_WORKSPACES ||--o{ V4_DESK_TICKETS : owns
    V4_MEMBERS o|--o{ V4_DESK_TICKETS : handles
    V4_DESK_TICKETS ||--o{ V4_DESK_COMMENTS : contains
    V4_DESK_TICKETS ||--o{ V4_DESK_HISTORY : records
    V4_WORKSPACES ||--o{ V4_DESK_ARTICLES : owns
```

```mermaid
erDiagram
    V4_WORKSPACES ||--o{ V4_INTEGRATION_ENDPOINTS : configures
    V4_INTEGRATION_ENDPOINTS ||--o{ V4_INTEGRATION_RUNS : records
    V4_INTEGRATION_RUNS o|--o| V4_INTEGRATION_RUNS : retries
```
