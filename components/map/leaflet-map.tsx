"use client"

import { useEffect, useMemo, useState } from 'react'
import L from 'leaflet'
import dynamic from 'next/dynamic'

// Load React-Leaflet dynamically to avoid SSR issues
const MapContainer = dynamic(async () => (await import('react-leaflet')).MapContainer, { ssr: false })
const TileLayer = dynamic(async () => (await import('react-leaflet')).TileLayer, { ssr: false })
const Marker = dynamic(async () => (await import('react-leaflet')).Marker, { ssr: false })
const Popup = dynamic(async () => (await import('react-leaflet')).Popup, { ssr: false })

export type MapPoint = {
  id: string
  type: 'health' | 'water' | 'hospital'
  name?: string
  village?: string
  lat?: number | null
  lng?: number | null
  severity?: 'low' | 'moderate' | 'high'
  risk?: 'low' | 'moderate' | 'high'
  extra?: Record<string, any>
}

export default function LeafletMap({ points }: { points: MapPoint[] }) {
  const center = useMemo<[number, number]>(() => [20.5937, 78.9629], []) // India center
  const validPoints: MapPoint[] = (points || []).filter((p): p is MapPoint & { lat: number; lng: number } => typeof p.lat === 'number' && typeof p.lng === 'number')

  // Avoid SSR mismatch by deferring render
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null

  // Icon helpers: distinct shapes for health vs water
  const colorForLevel = (level?: 'low' | 'moderate' | 'high') => {
    const l = level || 'moderate'
    if (l === 'low') return '#22c55e' // green
    if (l === 'high') return '#ef4444' // red
    return '#f59e0b' // orange
  }
  const makeCircleIcon = (color: string) =>
    L.divIcon({
      className: '',
      html: `<div style=\"width:18px;height:18px;border-radius:50%;background:${color};border:2px solid white;box-shadow:0 0 0 2px ${color}33\"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
      popupAnchor: [0, -10],
    })
  const makeTriangleIcon = (color: string) =>
    L.divIcon({
      className: '',
      html: `<div style=\"width:0;height:0;border-left:10px solid transparent;border-right:10px solid transparent;border-bottom:18px solid ${color};\"></div>`,
      iconSize: [20, 18],
      iconAnchor: [10, 12],
      popupAnchor: [0, -10],
    })
  const makeDiamondIcon = (color: string) =>
    L.divIcon({
      className: '',
      html: `<div style=\"width:14px;height:14px;background:${color};transform:rotate(45deg);border:2px solid white;box-shadow:0 0 0 2px ${color}33\"></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
      popupAnchor: [0, -10],
    })
  const makeIconForPoint = (p: MapPoint) => {
    if (p.type === 'health') {
      const sev = p.severity || 'moderate'
      const color = colorForLevel(sev)
      if (sev === 'high') return makeTriangleIcon(color)
      return makeCircleIcon(color)
    }
    // water
    const risk = p.risk || 'moderate'
    const color = colorForLevel(risk)
    return makeDiamondIcon(color)
  }

  return (
    <div className="relative h-96 md:h-[480px] rounded-lg overflow-hidden z-0">
      <MapContainer
        center={center}
        zoom={5}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom={true}
        dragging={true}
        // We'll handle double-click manually to also pan towards the tap point
        doubleClickZoom={false}
        touchZoom={true}
        zoomControl={true}
        wheelDebounceTime={20}
        wheelPxPerZoomLevel={120}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a> contributors"
        />
        <MapInitializer points={validPoints} />
        <MapInteractions />
        <MapLocateButton />
        {validPoints.map((p) => (
          <Marker key={p.id} position={[p.lat as number, p.lng as number]} icon={makeIconForPoint(p)}>
            <Popup>
              <div className="space-y-1 text-sm">
                <div className="font-medium">{p.name || p.village || p.id}</div>
                {p.type === 'health' && (
                  <>
                    {p.severity && <div>Severity: {p.severity}</div>}
                    {p.extra?.cases != null && <div>Cases: {p.extra.cases}</div>}
                    {Array.isArray(p.extra?.symptoms) && p.extra!.symptoms.length > 0 && (
                      <div>Symptoms: {p.extra!.symptoms.join(', ')}</div>
                    )}
                  </>
                )}
                {p.type === 'water' && (
                  <>
                    {p.risk && <div>Risk: {p.risk}</div>}
                    {p.extra?.sourceType && <div>Source: {p.extra.sourceType}</div>}
                    {p.extra?.turbidity != null && <div>Turbidity: {p.extra.turbidity}</div>}
                    {p.extra?.ph != null && <div>pH: {p.extra.ph}</div>}
                  </>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}

function MapInitializer({ points }: { points: MapPoint[] }) {
  // Lazily obtain useMap to avoid SSR import issues
  const { useMap } = require('react-leaflet') as { useMap: () => any }
  const map = useMap()

  // Ensure correct tile sizing after mount
  useEffect(() => {
    setTimeout(() => map.invalidateSize?.(), 0)
  }, [map])

  // Fit bounds to points whenever they change
  useEffect(() => {
    if (points && points.length > 0) {
      const bounds = L.latLngBounds(points.map((p) => [p.lat as number, p.lng as number]))
      map.fitBounds(bounds, { padding: [30, 30] })
    }
  }, [map, points])

  return null
}

function MapInteractions() {
  const { useMap, useMapEvents } = require('react-leaflet') as { useMap: () => any; useMapEvents: any }
  const map = useMap()

  useMapEvents({
    click(e: any) {
      // Single tap/click: pan to the clicked point without changing zoom
      map.panTo(e.latlng, { animate: true })
    },
    dblclick(e: any) {
      // Double tap/click: move towards tap point and zoom in one level
      const nextZoom = Math.min((map.getZoom?.() ?? 5) + 1, 18)
      map.flyTo(e.latlng, nextZoom, { duration: 0.6 })
    },
    contextmenu(e: any) {
      // Right click (or long press on some devices): move and zoom out one level
      const nextZoom = Math.max((map.getZoom?.() ?? 5) - 1, 2)
      map.flyTo(e.latlng, nextZoom, { duration: 0.6 })
    },
  })

  return null
}

function MapLocateButton() {
  const { useMap } = require('react-leaflet') as { useMap: () => any }
  const map = useMap()

  useEffect(() => {
    let userMarker: L.Marker | null = null
    const LocateControl = (L.Control as any).extend({
      options: { position: 'topleft' },
      onAdd: (_map: L.Map) => {
      const div = L.DomUtil.create('div', 'leaflet-bar leaflet-control')
      const a = L.DomUtil.create('a', '', div)
      a.href = '#'
      a.title = 'Locate me'
      a.innerHTML = '⌖'
      a.style.width = '32px'
      a.style.height = '32px'
      a.style.lineHeight = '32px'
      a.style.textAlign = 'center'
      a.style.fontSize = '18px'
      a.style.cursor = 'pointer'
      L.DomEvent.on(a, 'click', (e: any) => {
        L.DomEvent.stopPropagation(e)
        L.DomEvent.preventDefault(e)
        if (!('geolocation' in navigator)) {
          alert('Geolocation not supported on this device')
          return
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const { latitude, longitude } = pos.coords
            const latlng = L.latLng(latitude, longitude)
            map.flyTo(latlng, Math.max((map.getZoom?.() ?? 5), 13), { duration: 0.8 })
            // Drop or update a temporary marker
            const icon = L.divIcon({
              className: '',
              html: `<div style="width:16px;height:16px;border-radius:50%;background:#3b82f6;border:2px solid white;box-shadow:0 0 0 2px #3b82f633"></div>`,
              iconSize: [16, 16],
              iconAnchor: [8, 8],
            })
            if (userMarker) {
              userMarker.setLatLng(latlng)
            } else {
              userMarker = L.marker(latlng, { icon }).addTo(map)
            }
          },
          (err) => {
            console.error('Geolocation error', err)
            alert('Unable to get your location')
          },
          { enableHighAccuracy: true, timeout: 10000 }
        )
      })
        return div
      },
      onRemove: () => {}
    })
    const ctrl: L.Control = new LocateControl()
    ctrl.addTo(map)
    return () => {
      ctrl.remove()
      if (userMarker) {
        try { map.removeLayer(userMarker) } catch {}
      }
    }
  }, [map])

  return null
}
