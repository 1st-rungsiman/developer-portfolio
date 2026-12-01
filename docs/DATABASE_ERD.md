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
