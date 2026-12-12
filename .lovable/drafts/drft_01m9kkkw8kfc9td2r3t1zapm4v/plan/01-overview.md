# 2026 Admin report: Overview and Claim Trends

A layout pass on the 2026 report in this draft only, with the feel of a modern sports newspaper inside the existing GameLens theme: thin rules between sections instead of heavy boxes, small uppercase section labels, compact rows, and large fixed-width figures. Fonts and colours are the ones GameLens already uses. Every figure, label and link target stays as the dev API sends it; nothing is recounted, and no new requests are added.

## Two linkable views

A two-item switch sits under the season banner: **Overview** and **Claim Trends**. Each is a normal link, so it can be bookmarked, opened in a new tab, and reached with Back.

- Overview: `/admin/claim-health?report=2026`
- Claim Trends: `/admin/claim-health?report=2026&view=trends`
- Claim Trends with an area open: `…&view=trends&area=disruption-and-turnovers`

Existing area links without `view` (for example `?report=2026&area=disruption-and-turnovers`) open Claim Trends with that area selected, so saved links keep working. Week and game links are unchanged. The switch appears on the season level only; week and game pages keep their breadcrumb, and "back" from a week or game opened with an area returns to Claim Trends with that area.

## Overview

1. **A compact scoreboard strip** replacing the large pick card: one band divided by thin vertical rules into winner-pick accuracy, claim validation, finals graded, and pending games when any exist (grey, as today). Each cell has a small label, one large figure, and its exact counts on the line beneath. Pick provenance stays directly beside the accuracy figure, in the form "76 of 123 decided picks · all reconstructed" (or the reconstructed / saved-pregame split when both exist), using the API's own counts.
2. **Weeks table as the lead story**: the widest block, directly under the scoreboard, with the same columns and week links as now and thin row dividers.
3. **Evidence coverage as a narrow sidebar** to its right on desktop: saved pregame, reconstructed and pregame inputs unavailable, each with its game count and existing one-line meaning, separated by thin rules.
4. Collapsed **Pick details** and **Data details** stay at the bottom with their current content.

The four football areas move to Claim Trends. Overview's claim-validation tile links there.
