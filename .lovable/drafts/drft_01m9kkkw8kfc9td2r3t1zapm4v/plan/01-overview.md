# 2026 Admin report: Overview and Claim Trends

A layout pass on the 2026 report in this draft only. Every figure, label and link target stays as the dev API sends it; nothing is recounted, and no new requests are added.

## Two linkable views

A two-item switch sits under the season banner: **Overview** and **Claim Trends**. Each is a normal link, so it can be bookmarked, opened in a new tab, and reached with Back.

- Overview: `/admin/claim-health?report=2026`
- Claim Trends: `/admin/claim-health?report=2026&view=trends`
- Claim Trends with an area open: `…&view=trends&area=disruption-and-turnovers`

Existing area links without `view` (for example `?report=2026&area=disruption-and-turnovers`) open Claim Trends with that area selected, so saved links keep working. Week and game links are unchanged. The switch appears on the season level only; week and game pages keep their breadcrumb, and "back" from a week or game opened with an area returns to Claim Trends with that area.

## Overview

1. **One KPI strip** replacing the large pick card: winner-pick accuracy (correct / decided), claim validation (validated / eligible), finals graded (graded / finals), and pending games when any exist (grey, as today). Four tiles in one row on desktop, two by two on a phone.
2. **Weeks table as the main block**, with the same columns and week links as now.
3. **Evidence coverage beside it on desktop** (below it on a phone): saved pregame, reconstructed and pregame inputs unavailable, each with its game count and existing one-line meaning.
4. Collapsed **Pick details** and **Data details** stay at the bottom with their current content.

The four football areas move to Claim Trends. Overview's claim-validation tile links there.
