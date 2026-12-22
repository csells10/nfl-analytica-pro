## Technical details

- `src/lib/claim-health-season-api.ts`: replace only `CLAIM_HEALTH_ORIGIN` with the main API origin and update its route-specific comments. Keep the existing Firebase bearer token, response validation, query keys, retry behavior, and unpersisted admin cache unchanged.
- `src/components/admin/HistoricalPreview.tsx`: remove the `Badge` block from `ReportBanner`, remove the unused `Badge` import, and update only the candidate reference in `DataDetails`.
- `src/test/claim-health-preview.test.tsx`: rename the candidate request test, assert the exact production origin, and assert the candidate badge is absent. Keep the existing response, evidence-label, navigation, and calculation fixtures unchanged.
- Do not edit `src/pages/AdminClaimHealth.tsx` or `src/components/AppShell.tsx`; their current tab and Admin-link behavior already matches the request.

## Checks

- Run `src/test/claim-health-preview.test.tsx` and `src/test/app-shell-navigation.test.tsx` with the existing Vitest setup.
- Read the platform build result after the edits and resolve any reported type or build errors.
- Do not publish, accept the draft, deploy a service, or change configuration.
