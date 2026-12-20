# Awan Observatory

[Open the dashboard](https://ahmadawan.com/awan-observatory/)

Serve the repository root with a static HTTP server, for example `python3 -m http.server 8000`. No keys or build step required.

Select ICEYE, Other SAR or Starlink. View all restores the whole selected catalog. Helsinki filters it to spacecraft with upcoming passes above 10° elevation. Checkboxes control individual spacecraft. Choose a pass to preview peak elevation, or Now to resume real time. Only the orbital view simulates time.

Satellite.js propagates public CelesTrak elements. A worker estimates Helsinki passes at 20-second intervals for SAR and 60 seconds for Starlink, then refines detected crossings by bisection and estimates the peak with a local search. Brief grazing passes can be missed. The globe uses orthographic projection and shows altitude. Earth, illustrative clouds and star background via three-globe. Coastline data from Natural Earth via world-atlas, projected using D3. Sky calculations by SunCalc. Forecast data from [Open-Meteo](https://open-meteo.com/) under CC BY 4.0. NOAA SWPC provides OVATION and space weather. The forecast overlay represents auroral activity, not guaranteed visibility.

### Rendering and data

Layers controls the orbit plane, satellite labels, opacity, Starlink density and Moon. The amber line uses SGP4 positions over one revolution projected with a common sidereal rotation. Arrows of light indicate direction, not speed. The plane is illustrative. The Moon uses SunCalc at the display time, with compressed distance and scaled size. Density uses equal-area longitude and sine-latitude cells. The legend is relative to the most populated cell. Background Starlink markers interpolate between 30-second samples.

All measurements and elements stay in page memory. There is no backend, service worker, analytics, or archive. Ordinary static resources can be cached by the browser. Refresh schedules are 3 hours for catalogs, 10 minutes for local weather, 5 minutes for NOAA. Starlink falls back to recent public TLE mirrors at astrion-tech/celestrak-mirror and caelo-works/tle-mirror.

Earth day/night, Milky Way and Moon textures by [Solar System Scope](https://www.solarsystemscope.com/textures/) via Wikimedia Commons ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), adapted with custom lighting. Relief and specular maps from Three.js examples. 8K textures require WebGL, sufficient GPU capacity and network availability.

### Observatory views

Orbit includes search by NORAD number or spacecraft name, tracking cameras, natural, technical and night surfaces, and Starlink shell filters. Observer shows Helsinki passes, approximate sky positions and weather. SAR Explorer compares public mission families and uses spherical geometry with a user-selected incidence angle. Aurora combines the OVATION forecast with hourly clouds and darkness. Space weather shows recent measurements and the NOAA Kp outlook. Analytics summarizes the filtered population and future pass opportunities.

Use `node test.cjs` to check script syntax, static UI references, storage restrictions and pass refinement against a synthetic track. The tests do not establish the accuracy of upstream orbit data.


### Ground tracks and pass previews

The inspector plots the sub-satellite ground track from 45 minutes before to 45 minutes after the displayed time. The orbital arc uses a common Earth rotation angle, while the map accounts for Earth's rotation at each sample. Observer can filter by peak elevation and replay a detected pass at 10×. Calendar creates a local iCalendar download only on request.

Natural mode uses the displayed solar direction and a smooth transition at the horizon. Daylight labels use the conventional −0.833° sunrise threshold. Helsinki times follow Europe/Helsinki. Technical and Night are display modes, not observations. Clouds are illustrative.
