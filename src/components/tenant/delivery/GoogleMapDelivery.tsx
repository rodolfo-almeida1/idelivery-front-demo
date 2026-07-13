'use client'

import { useState, useEffect, useRef } from 'react'
import { AlertCircle } from 'lucide-react'
import { hasGoogleMapsApiKey, loadGoogleMapsLibrary } from '@/lib/maps/load-google-maps'

interface LatLng { lat: number; lng: number }

interface CircleZone {
  id: string
  center: LatLng
  radiusKm: number
  label: string
  color?: string
}

interface PolygonZone {
  id: string
  points: LatLng[]
  label: string
  color?: string
}

interface Props {
  center?: LatLng
  zoom?: number
  height?: string
  /** Circles to display (radius zones) */
  circles?: CircleZone[]
  /** Polygons to display (custom zones) */
  polygons?: PolygonZone[]
  /** Drawing mode: 'circle' | 'polygon' | null */
  drawingMode?: 'circle' | 'polygon' | null
  /** Called when user draws a new circle */
  onCircleDrawn?: (center: LatLng, radiusKm: number) => void
  /** Called when user draws a new polygon */
  onPolygonDrawn?: (points: LatLng[]) => void
  /** Marker at store location */
  storeMarker?: LatLng | null
}

const COLORS = ['#3B82F6', '#10B981', '#8B5CF6', '#F59E0B', '#EF4444', '#EC4899']

const DEFAULT_CENTER: LatLng = { lat: -8.0476, lng: -34.877 } // Recife, PE

function formatCenterKey(center?: LatLng): string {
  if (!center) return 'default'
  const lat = Number(center.lat)
  const lng = Number(center.lng)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return 'default'
  return `${lat.toFixed(6)},${lng.toFixed(6)}`
}

/** Inclinação 3D (foto oblíqua / prédios) — Google só aplica em zoom alto em satélite/híbrido */
const TILT_ZOOM_MIN = 18

function applyMapTiltForZoom(map: google.maps.Map) {
  const z = map.getZoom() ?? 0
  map.setTilt(z >= TILT_ZOOM_MIN ? 45 : 0)
}

export default function GoogleMapDelivery({
  center,
  zoom = 17,
  height = '420px',
  circles = [],
  polygons = [],
  drawingMode = null,
  onCircleDrawn,
  onPolygonDrawn,
  storeMarker,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<google.maps.Map | null>(null)
  const drawingManagerRef = useRef<google.maps.drawing.DrawingManager | null>(null)
  const circleOverlaysRef = useRef<Map<string, google.maps.Circle>>(new Map())
  const polygonOverlaysRef = useRef<Map<string, google.maps.Polygon>>(new Map())
  const storeMarkerRef = useRef<google.maps.Marker | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [drawingReady, setDrawingReady] = useState(false)

  useEffect(() => {
    if (!hasGoogleMapsApiKey()) {
      setError('Chave do Google Maps não configurada (NEXT_PUBLIC_GOOGLE_MAPS_API_KEY).')
      return
    }
    let cancelled = false
    void loadGoogleMapsLibrary('maps')
      .then(() => {
        if (!cancelled) setLoaded(true)
      })
      .catch((err) => {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err)
          setError(
            msg.includes('importLibrary')
              ? 'Não foi possível carregar o Google Maps. Verifique a chave e se a Maps JavaScript API está ativa.'
              : `Não foi possível carregar o Google Maps: ${msg}`
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!loaded || drawingReady) return
    let cancelled = false
    void loadGoogleMapsLibrary('drawing')
      .then(() => {
        if (!cancelled) setDrawingReady(true)
      })
      .catch(() => {
        // Mapa funciona sem desenho de polígonos; aviso só no console.
        console.warn('[GoogleMapDelivery] biblioteca drawing indisponível — desenho de áreas desabilitado')
      })
    return () => {
      cancelled = true
    }
  }, [loaded, drawingReady])

  const centerKey = formatCenterKey(center)

  // Initialize map
  useEffect(() => {
    if (!loaded || !containerRef.current) return
    try {
      const mapCenter = center ?? DEFAULT_CENTER
      const map = new google.maps.Map(containerRef.current, {
        center: mapCenter,
        zoom,
        mapTypeId: google.maps.MapTypeId.ROADMAP,
        mapTypeControl: true,
        mapTypeControlOptions: {
          style: google.maps.MapTypeControlStyle.HORIZONTAL_BAR,
          position: google.maps.ControlPosition.TOP_RIGHT,
          mapTypeIds: [
            google.maps.MapTypeId.ROADMAP,
            google.maps.MapTypeId.HYBRID,
            google.maps.MapTypeId.SATELLITE,
          ],
        },
        rotateControl: true,
        tilt: 0,
        gestureHandling: 'greedy',
        streetViewControl: false,
        fullscreenControl: true,
        styles: [{ featureType: 'poi', elementType: 'labels', stylers: [{ visibility: 'off' }] }],
      })
      map.addListener('zoom_changed', () => applyMapTiltForZoom(map))
      map.addListener('maptypeid_changed', () => {
        const type = map.getMapTypeId()
        if (type === google.maps.MapTypeId.ROADMAP || type === google.maps.MapTypeId.TERRAIN) {
          map.setTilt(0)
        } else {
          applyMapTiltForZoom(map)
        }
      })
      mapRef.current = map
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(`Erro ao abrir o mapa: ${msg}`)
      return
    }

    return () => {
      circleOverlaysRef.current.forEach((c) => c.setMap(null))
      circleOverlaysRef.current.clear()
      polygonOverlaysRef.current.forEach((p) => p.setMap(null))
      polygonOverlaysRef.current.clear()
      if (storeMarkerRef.current) storeMarkerRef.current.setMap(null)
      storeMarkerRef.current = null
      drawingManagerRef.current?.setMap(null)
      drawingManagerRef.current = null
      mapRef.current = null
    }
  }, [loaded])

  // Drawing manager (opcional — só após biblioteca drawing carregar)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !drawingReady || drawingManagerRef.current) return
    const drawing = window.google?.maps?.drawing
    if (!drawing) return

    try {
      const dm = new drawing.DrawingManager({
        drawingMode: null,
        drawingControl: false,
        circleOptions: {
          fillColor: '#3B82F6',
          fillOpacity: 0.18,
          strokeColor: '#3B82F6',
          strokeWeight: 2,
          editable: true,
        },
        polygonOptions: {
          fillColor: '#8B5CF6',
          fillOpacity: 0.18,
          strokeColor: '#8B5CF6',
          strokeWeight: 2,
          editable: true,
        },
      })
      dm.setMap(map)
      drawingManagerRef.current = dm

      dm.addListener('circlecomplete', (circle: google.maps.Circle) => {
        const c = circle.getCenter()
        const r = circle.getRadius()
        if (c && onCircleDrawn) onCircleDrawn({ lat: c.lat(), lng: c.lng() }, r / 1000)
        circle.setMap(null)
        dm.setDrawingMode(null)
      })

      dm.addListener('polygoncomplete', (polygon: google.maps.Polygon) => {
        const path = polygon.getPath()
        const points: LatLng[] = []
        path.forEach((p) => points.push({ lat: p.lat(), lng: p.lng() }))
        if (onPolygonDrawn) onPolygonDrawn(points)
        polygon.setMap(null)
        dm.setDrawingMode(null)
      })
    } catch (err) {
      console.warn('[GoogleMapDelivery] DrawingManager indisponível', err)
    }
  }, [drawingReady, loaded, onCircleDrawn, onPolygonDrawn])

  // Update drawing mode
  useEffect(() => {
    const dm = drawingManagerRef.current
    const drawing = window.google?.maps?.drawing
    if (!dm || !drawing) return
    if (drawingMode === 'circle') dm.setDrawingMode(drawing.OverlayType.CIRCLE)
    else if (drawingMode === 'polygon') dm.setDrawingMode(drawing.OverlayType.POLYGON)
    else dm.setDrawingMode(null)
  }, [drawingMode, loaded, drawingReady])

  // Sync circles
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    const existing = circleOverlaysRef.current
    const ids = new Set(circles.map((c) => c.id))
    existing.forEach((overlay, id) => {
      if (!ids.has(id)) { overlay.setMap(null); existing.delete(id) }
    })
    circles.forEach((zone, i) => {
      if (existing.has(zone.id)) {
        const o = existing.get(zone.id)!
        o.setCenter(zone.center)
        o.setRadius(zone.radiusKm * 1000)
      } else {
        const color = zone.color ?? COLORS[i % COLORS.length]
        const overlay = new google.maps.Circle({
          map,
          center: zone.center,
          radius: zone.radiusKm * 1000,
          fillColor: color,
          fillOpacity: 0.18,
          strokeColor: color,
          strokeWeight: 2,
        })
        existing.set(zone.id, overlay)
      }
    })
  }, [circles, loaded])

  // Sync polygons
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    const existing = polygonOverlaysRef.current
    const ids = new Set(polygons.map((p) => p.id))
    existing.forEach((overlay, id) => {
      if (!ids.has(id)) { overlay.setMap(null); existing.delete(id) }
    })
    polygons.forEach((zone, i) => {
      if (existing.has(zone.id)) {
        existing.get(zone.id)!.setPath(zone.points)
      } else {
        const color = zone.color ?? COLORS[i % COLORS.length]
        const overlay = new google.maps.Polygon({
          map,
          paths: zone.points,
          fillColor: color,
          fillOpacity: 0.18,
          strokeColor: color,
          strokeWeight: 2,
        })
        existing.set(zone.id, overlay)
      }
    })
  }, [polygons, loaded])

  // Sync store marker
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    if (storeMarkerRef.current) storeMarkerRef.current.setMap(null)
    if (storeMarker) {
      storeMarkerRef.current = new google.maps.Marker({
        map,
        position: storeMarker,
        title: 'Sua loja',
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 10,
          fillColor: '#3B82F6',
          fillOpacity: 1,
          strokeColor: '#fff',
          strokeWeight: 2,
        },
      })
    }
  }, [storeMarker, loaded])

  // Atualiza centro quando coordenadas da loja chegam após o geocode
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    map.setCenter(center ?? DEFAULT_CENTER)
    map.setZoom(zoom)
    applyMapTiltForZoom(map)
  }, [centerKey, zoom, loaded, center])

  if (error) {
    return (
      <div style={{ height }} className="flex flex-col items-center justify-center gap-3 bg-gray-50 dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700">
        <AlertCircle className="w-8 h-8 text-amber-500" />
        <p className="text-sm text-gray-600 dark:text-gray-300 max-w-xs text-center">{error}</p>
      </div>
    )
  }

  if (!loaded) {
    return (
      <div style={{ height }} className="flex items-center justify-center bg-gray-50 dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700">
        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="relative rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700">
      <div ref={containerRef} style={{ height, width: '100%' }} />
      <p className="pointer-events-none absolute bottom-2 left-2 right-2 text-center text-[10px] text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
        Alterne para satélite no canto superior · zoom alto permite vista 3D
      </p>
    </div>
  )
}
