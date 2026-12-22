# Rename Admin Claim Health report tabs

Update the two report switcher tab labels on the Admin Claim Health page in the current draft:

- `2025 Pilot` -> `2023–2025` (with an en dash)
- `2026 Historical Preview` -> `2026`

## Scope and boundaries

- Change only the two tab labels in the report switcher.
- Keep both underlying reports, their URLs (`/admin/claim-health` and `/admin/claim-health?report=2026`), and their default tab behavior unchanged.
- Keep all API routing unchanged (including the 2026 report's `packet4-candidate` origin and the existing main API origin for everything else).
- Keep the preview badge, evidence labels, headings, and all other copy unchanged.
- Leave the draft unaccepted and unpublished.