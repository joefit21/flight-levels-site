'use client'
import { useEffect, useRef, useState } from 'react'

// Winds aloft come from the Aviation Weather Center's GFA map, with our route drawn on it.
// The URL settings below are not documented by NOAA. If the map or the route line stops
// appearing, compare with a fresh permalink from https://aviationweather.gov/gfa/
const LEVELS = [
  { value: 120, label: '12,000 ft' },
  { value: 150, label: '15,000 ft' },
]
const MAX_HEIGHT = 480
// GFA's title and time stamp don't shrink, so on a phone the map is drawn at least this
// wide and then scaled down to fit
const MIN_DRAWN_WIDTH = 420
const HOUR = 60 * 60 * 1000
const localTime = (options) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', hour: 'numeric', minute: '2-digit', ...options })
const LOCAL_START = localTime({ weekday: 'short' })
const LOCAL_END = localTime({ timeZoneName: 'short' })

// GFA has a separate forecast for every hour and shows the one for the current UTC hour,
// so each is on screen from its valid time until the next hour
function validPeriod(hour) {
  const h = new Date(hour).getUTCHours()
  const zulu = (n) => String(n).padStart(2, '0') + '00'
  return {
    zulu: `${zulu(h)}\u2013${zulu(h + 1)}Z`,
    local: `${LOCAL_START.format(hour)} \u2013 ${LOCAL_END.format(hour + HOUR)}`,
  }
}

function gfaUrl({ path, center, zoom, level, embed }) {
  return (
    'https://aviationweather.gov/gfa/?tab=winds' +
    `&center=${center}&zoom=${zoom}&level=${level}` +
    // VFR sectional with wind barbs only: opacity 0 hides the speed shading but keeps the altitude label
    '&basemap=vfrChart&layers=weather,windbarb&weatheropacity=0&windbarbdensity=-1' +
    `&mapLayers=basicMap,fltpath&fltpathpath=${path}` +
    (embed ? '&gui=0' : '')
  )
}

// Largest whole zoom level at which the route fits in the box
function fit([south, west, north, east], width, height) {
  const y = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
  const zoomX = Math.log2(((width - 40) * 360) / (256 * (east - west)))
  const zoomY = Math.log2(((height - 80) * 2 * Math.PI) / (256 * (y(north) - y(south))))
  return {
    zoom: Math.max(6, Math.min(10, Math.floor(Math.min(zoomX, zoomY)))),
    center: `${((south + north) / 2).toFixed(2)},${((west + east) / 2).toFixed(2)}`,
  }
}

export default function WindsAloft({ path, bounds, routeName }) {
  const [level, setLevel] = useState(LEVELS[0].value)
  const [width, setWidth] = useState(0)
  const [unlocked, setUnlocked] = useState(false)
  const [hour, setHour] = useState(0)
  const box = useRef(null)

  useEffect(() => {
    setWidth(box.current.clientWidth)
  }, [])

  // Follow the clock, so a page left open reloads the map when the forecast hour changes
  useEffect(() => {
    const update = () => setHour(Math.floor(Date.now() / HOUR) * HOUR)
    update()
    const timer = setInterval(update, 15000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])

  const drawnWidth = Math.max(width, MIN_DRAWN_WIDTH)
  const scale = width / drawnWidth
  const height = width ? Math.min(MAX_HEIGHT, Math.round(width * 1.3)) : MAX_HEIGHT
  const view = width ? fit(bounds, drawnWidth, height / scale) : null
  const src = view && gfaUrl({ path, level, embed: true, ...view })
  const period = hour > 0 && validPeriod(hour)

  return (
    <div>
      <div className="flex gap-2 mb-3" role="group" aria-label="Altitude">
        {LEVELS.map((l) => (
          <button
            key={l.value}
            type="button"
            aria-pressed={level === l.value}
            onClick={() => setLevel(l.value)}
            className={`flex-1 text-xs font-semibold px-2 py-2 rounded-lg border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              level === l.value
                ? 'bg-[#1d4ed8] text-white border-[#1d4ed8]'
                : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>

      <div className="text-xs font-semibold text-gray-700 mb-2 min-h-4">
        {period && (
          <>
            Forecast valid {period.zulu}{' '}
            <span className="whitespace-nowrap font-normal text-gray-500">({period.local})</span>
          </>
        )}
      </div>

      <div
        ref={box}
        className="relative border border-gray-200 rounded-md overflow-hidden bg-gray-100"
        style={{ height }}
      >
        {src && hour > 0 && (
          // A new frame for each view and hour, so switching doesn't add to the browser's Back history
          <iframe
            key={`${hour} ${src}`}
            src={src}
            title={`Winds aloft along the ${routeName} route`}
            sandbox="allow-scripts allow-same-origin"
            className="block max-w-none origin-top-left"
            style={{ width: drawnWidth, height: height / scale, transform: `scale(${scale})` }}
          />
        )}
        {/* Locked until tapped, so the map doesn't swallow page scrolling on a phone */}
        {!unlocked && (
          <button
            type="button"
            onClick={() => setUnlocked(true)}
            className="absolute inset-0 flex items-start justify-end p-2 cursor-pointer"
          >
            <span className="bg-white/95 border border-gray-200 rounded-full px-3 py-1 text-xs font-semibold text-gray-700">
              Tap to move map
            </span>
          </button>
        )}
      </div>

      <div className="mt-2 text-xs text-gray-500">
        From the NOAA Aviation Weather Center. The time printed on the map is the current time, not
        the forecast time. The line shows the general route, not a course to fly.{' '}
        {view && (
          <a
            href={gfaUrl({ path, level, embed: false, ...view })}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#1d4ed8] hover:underline"
          >
            See later forecast hours &#8599;
          </a>
        )}{' '}
        <span className="text-gray-400">
          (Opening that leaves this chart and route in your own GFA settings.)
        </span>
      </div>
    </div>
  )
}
