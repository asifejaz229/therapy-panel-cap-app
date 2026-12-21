# Start the Forecast free therapy hours panel-cap app on http://localhost:<Port> (serves ./public). Rebuild data first with build_data.py.
param([int]$Port = 8765)
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
uv run --no-project --python 3.11 python -m http.server $Port --bind 127.0.0.1 --directory "$here\public"
