# Awan Observatory

[Open the dashboard](https://ahmadawan.com/awan-observatory/)

Serve the repository root with a static HTTP server, for example `python3 -m http.server 8000`. No keys or build step required.

Select ICEYE, Other SAR or Starlink. View all restores the whole selected catalog. Helsinki filters it to spacecraft with upcoming passes above 10° elevation. Checkboxes control individual spacecraft. Choose a pass to preview peak elevation, or Now to resume real time. Only the orbital view simulates time.

Satellite.js propagates public CelesTrak elements. A worker estimates Helsinki passes at 20-second intervals for SAR and 60 seconds for Starlink. Brief grazing passes can be missed. The globe uses orthographic projection and shows altitude. Earth, illustrative clouds and star background via three-globe. Coastline data from Natural Earth via world-atlas, projected using D3. Sky calculations by SunCalc. Forecast data from [Open-Meteo](https://open-meteo.com/) under CC BY 4.0. NOAA SWPC provides OVATION and space weather. The forecast overlay represents auroral activity, not guaranteed visibility.

### Rendering and data

Layers controls the orbit plane, satellite labels, opacity, Starlink density and Moon. The amber line uses SGP4 positions over one revolution projected with a common sidereal rotation. Arrows of light indicate direction, not speed. The plane is illustrative. The Moon uses SunCalc at the display time, with compressed distance and scaled size. Density is relative to the visible projected population.

All measurements and elements stay in page memory. There is no backend, service worker, analytics, or archive. Ordinary static resources can be cached by the browser. Refresh schedules are 3 hours for catalogs, 10 minutes for local weather, 5 minutes for NOAA. Starlink falls back to recent public TLE mirrors at astrion-tech/celestrak-mirror and caelo-works/tle-mirror.

Earth day/night, Milky Way and Moon textures by [Solar System Scope](https://www.solarsystemscope.com/textures/) via Wikimedia Commons ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), adapted with custom lighting. Relief and specular maps from Three.js examples. 8K textures require WebGL, sufficient GPU capacity and network availability.