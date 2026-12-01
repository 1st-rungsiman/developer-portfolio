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
