# Awan Observatory

An ICEYE, SAR and Starlink sky dashboard for GitHub Pages. Drag the globe, select a satellite or pass, and scrub six hours either side of now. The other panels stay on Helsinki local time.

Run locally with `python3 -m http.server 8000` and open http://localhost:8000. No build or API keys. Publish main at the repository root.

Uses D3, TopoJSON and Natural Earth via world-atlas, satellite.js with CelesTrak GP data, SunCalc, [Open-Meteo](https://open-meteo.com/) (CC BY 4.0) and NOAA SWPC. Data availability depends on upstream services. The next pass for each SAR object (or successive passes of a selected Starlink satellite) is sampled every 30 seconds for 24 hours above 10° elevation. Times are approximate and include daylight passes. No visibility guarantee.