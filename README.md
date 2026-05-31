# EpiMap

A simple epidemiology spot map website that reads case data from Google Sheets and displays interactive points plus 200m radius circles on a map.

## Features

- Maps latitude/longitude values stored in a single sheet column
- Displays `MORBIDITY_WEEK`, `FULL NAME`, and `CASE_ID`
- Builds a Leaflet map with 200m radius circles around each location
- Filters by `MORBIDITY_WEEK` and search by `FULL NAME` or `CASE_ID`
- Auto-refreshes data from Google Sheets every 60 seconds

## Setup

1. Open `index.html` in a browser.
2. Enter your Google Sheet ID.
3. Enter your sheet name or range (example: `Sheet1`).
4. Enter a Google API key with Sheets API enabled.
5. Enter the location column header name (example: `LAT_LNG`).
6. Click **Load Google Sheet**.

## Google Sheet format

Your sheet should include these headers somewhere in the first row:

- `LAT_LNG` (or your chosen location column) containing `latitude,longitude` in one cell
- `MORBIDITY_WEEK`
- `FULL NAME`
- `CASE_ID`

Example row:

| LAT_LNG | MORBIDITY_WEEK | FULL NAME | CASE_ID |
|---------|----------------|-----------|---------|
| 34.0522,-118.2437 | 12 | Doe, John, MD | CASE-001 |
