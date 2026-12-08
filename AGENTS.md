# AGENTS.md

- Admin reports that have no backend reader yet read a frozen export bundled as a lazily loaded data file, checked against expected totals on load and gated on the existing admin check. Why: keeps the browser away from BigQuery and makes a later swap to a live reader a one-file change.
- Counting and rate rules for admin reports live in `src/lib` helpers, not in components. Why: one tested place for numerators and denominators.
