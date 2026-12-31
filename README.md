# Therapy panel cap: forecast free therapy hours

Static replay app comparing three ways to decide when a therapist's calendar is open to new patients:
today's head count of Active panel rows, a checked-out head count, and the forecast free therapy hours rule.

- Providers are shown by id only. No patient data and no provider names are in this repo.
- Numbers are aggregates from staging data (synced from production), data through 19 Dec 2026.
- Open `public/index.html` through any static server, or use the published page.

Pages: Overview, Providers, Cap methods, Compare caps (KPIs, weekly recovered hours, pros and cons of the three rules), Config, Sessions & overbooking, How it works, Definitions.

Charts retain excluded weeks as missing values, not zero. Faint dotted connectors
provide visual continuity without estimating those values; hover or use "Show table"
to see why a week was excluded. Forecast-series dashes between adjacent observations
remain distinct from these faint connectors.

Saving configuration applies the latest slider values even if the preview is
still waiting to refresh.

Run regression tests: `node --test app.test.js`.
