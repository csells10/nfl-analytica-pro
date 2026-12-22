## Technical details

- File: `src/pages/AdminClaimHealth.tsx`
- Update `REPORTS` (lines 212–215) so:
  - `id: "pilot"` has `label: "2023–2025"`
  - `id: PREVIEW_REPORT` has `label: "2026"`
- No other files in `src/` reference `"2025 Pilot"` or `"2026 Historical Preview"`.

## Verification

- Run the focused Claim Health test suite (`src/test/claim-health-preview.test.tsx`) and confirm the build log is clean.
- Commit the label change in this draft only, leaving it unaccepted and unpublished.