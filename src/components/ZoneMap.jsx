import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const BOUNDS = [[0, 0], [1000, 1000]]

/** Territory zones on a 0-1000 square. Replace public/gateway-map.svg with your map image. */
export default function ZoneMap({ zones, onPick }) {
  const el = useRef(null)
  const layer = useRef(null)
  const pick = useRef(onPick)
  pick.current = onPick

  useEffect(() => {
    const map = L.map(el.current, { crs: L.CRS.Simple, minZoom: -2, maxZoom: 2, zoomSnap: 0.1, attributionControl: false })
    L.imageOverlay('/gateway-map.svg', BOUNDS).addTo(map)
    map.fitBounds(BOUNDS)
    map.on('click', (e) => pick.current?.({ x: Math.round(e.latlng.lng), y: Math.round(1000 - e.latlng.lat) }))
    layer.current = L.layerGroup().addTo(map)
    return () => map.remove()
  }, [])

  useEffect(() => {
    layer.current.clearLayers()
    for (const z of zones) {
      const at = [1000 - z.y, z.x]
      const shape = z.type === 'pin'
        ? L.circleMarker(at, { radius: 8, color: z.color, fillOpacity: 1 })
        : L.circle(at, { radius: z.r, color: z.color, fillOpacity: 0.18 })
      const label = document.createElement('span')
      label.textContent = z.name
      shape.bindTooltip(label, { permanent: true, direction: 'center' }).addTo(layer.current)
    }
  }, [zones])

  return <div ref={el} className="z-0 h-[560px] w-full overflow-hidden rounded-xl border border-line" />
}
