# Awan Observatory

[Open the dashboard](https://ahmadawan.com/awan-observatory/)

Serve the repository root with a static HTTP server, for example `python3 -m http.server 8000`. No keys or build step required.

Select ICEYE, Other SAR or Starlink. View all restores the whole selected catalog. Helsinki filters it to spacecraft with upcoming passes above 10° elevation. Checkboxes control individual spacecraft. Choose a pass to preview peak elevation, or Return to live to resume real time. Only the orbital view simulates time.

Satellite.js propagates public CelesTrak elements. A worker estimates Helsinki passes at 20-second intervals for SAR and 60 seconds for Starlink, then refines detected crossings by bisection and estimates the peak with a local search. Brief grazing passes can be missed. The globe uses orthographic projection and shows altitude. Earth, illustrative clouds and star background via three-globe. Coastline data from Natural Earth via world-atlas, projected using D3. Sky calculations by SunCalc. Forecast data from [Open-Meteo](https://open-meteo.com/) under CC BY 4.0. NOAA SWPC provides OVATION and space weather. The forecast overlay represents auroral activity, not guaranteed visibility.

### Rendering and data

Layers controls the orbit plane, satellite labels, opacity, Starlink density and Moon. The amber line uses SGP4 positions over one revolution projected with a common sidereal rotation. Arrows of light indicate direction, not speed. The plane is illustrative. The Moon uses SunCalc at the display time, with compressed distance and scaled size. Density uses a smoothed grid of equal-area longitude and sine-latitude cells. The legend is relative to the maximum smoothed density in the selected fleet. Zoom in to see individual satellites. Background Starlink markers interpolate between 30-second samples.

All measurements and elements stay in page memory. There is no backend, service worker, visitor tracking or data archive. Ordinary static resources can be cached by the browser. Refresh schedules are 3 hours for catalogs, 10 minutes for local weather, 5 minutes for NOAA. Starlink falls back to recent public TLE mirrors at astrion-tech/celestrak-mirror and caelo-works/tle-mirror.

Earth day/night, Milky Way and Moon textures by [Solar System Scope](https://www.solarsystemscope.com/textures/) via Wikimedia Commons ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), adapted with custom lighting. Relief and specular maps from Three.js examples. 8K textures require WebGL, sufficient GPU capacity and network availability.

### Observatory views

- **Orbit** includes name and NORAD search, a pass countdown, a ground track, tracking cameras, surface options and Starlink shell filters. The Analytics tab summarizes the selection and upcoming opportunities.
- **Observer** shows Helsinki passes, sky positions, weather and a solar elevation curve.
- **SAR** compares radar missions. Direction uses the change in latitude. Wavelengths are approximate band references from the [SAR Handbook](https://earthdata.nasa.gov/s3fs-public/2025-04/SARHB_CH2_Content.pdf) and [ESA Biomass](https://climate.esa.int/media/documents/18_Oct_09302_Albinet_-_BIOMASS.pdf). The incidence diagram assumes a spherical Earth. It cannot establish imaging plans.
- **Space weather** opens to Aurora with a current sky summary and a separate time for the OVATION forecast. Solar wind & Kp shows recent measurements and the NOAA outlook.

On phones, tap or swipe the bottom bar to open or close details. The header clock follows simulated time during playback. Return to live resets the clock. Forecasts and pass schedules always use real time.

Use `node test.cjs` to check script syntax, static UI references, storage restrictions and pass refinement against a synthetic track. The tests do not establish the accuracy of upstream orbit data.


### Ground tracks and pass previews

The inspector plots the sub-satellite ground track from 45 minutes before to 45 minutes after the displayed time. The orbital arc uses a common Earth rotation angle, while the map accounts for Earth's rotation at each sample. Observer can filter by peak elevation and replay a detected pass at 10×. Calendar creates a local iCalendar download only on request.

Natural mode uses the displayed solar direction and a smooth transition at the horizon. Daylight labels use the conventional −0.833° sunrise threshold. Helsinki times follow Europe/Helsinki. Technical and Night are display modes, not observations. Clouds are illustrative.
