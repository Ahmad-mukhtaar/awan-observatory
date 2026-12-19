# Awan Observatory

[Open the dashboard](https://ahmadawan.com/awan-observatory/)

Serve the repository root with a static HTTP server, for example `python3 -m http.server 8000`. No keys or build step required.

Select ICEYE, Other SAR or Starlink. View all restores the whole selected catalog. Helsinki filters it to spacecraft with upcoming passes above 10° elevation. Checkboxes control individual spacecraft. Choose a pass to preview peak elevation, or Now to resume real time. Only the orbital view simulates time.

Satellite.js propagates public CelesTrak elements. A worker estimates Helsinki passes at 20-second intervals for SAR and 60 seconds for Starlink. Brief grazing passes can be missed. The globe uses orthographic projection and shows altitude. Earth, illustrative clouds and star background via three-globe. Coastline data from Natural Earth via world-atlas, projected using D3. Sky calculations by SunCalc. Forecast data from [Open-Meteo](https://open-meteo.com/) under CC BY 4.0. NOAA SWPC provides OVATION and space weather. The forecast overlay represents auroral activity, not guaranteed visibility.