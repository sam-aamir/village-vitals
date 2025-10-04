"use client"

import { useEffect, useState } from "react"
import { AuthGuard } from "@/components/auth-guard"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { MapPin, Activity, Droplets, Hospital, Users, Phone, Navigation, Filter } from "lucide-react"
import dynamic from "next/dynamic"
const LeafletMap = dynamic(() => import("@/components/map/leaflet-map"), { ssr: false }) as any
const LeafletStyles = dynamic(() => import("@/components/map/leaflet-styles"), { ssr: false })

// Data loaded from backend
const healthIncidents: Array<any> = []
const waterSources: Array<any> = []
const healthCenters: Array<any> = []

export default function HealthMapPage() {
  const [selectedLocation, setSelectedLocation] = useState<any>(null)
  const [showHealthIncidents, setShowHealthIncidents] = useState(true)
  const [showWaterSources, setShowWaterSources] = useState(true)
  const [showHealthCenters, setShowHealthCenters] = useState(true)
  const [severityFilter, setSeverityFilter] = useState("all")
  const [allLocations, setAllLocations] = useState<any[]>([])

  // Summary counts
  const [healthCount, setHealthCount] = useState<number | null>(null)
  const [waterCount, setWaterCount] = useState<number | null>(null)
  const [facilityCount, setFacilityCount] = useState<number | null>(null)

  useEffect(() => {
    const fetchCounts = async () => {
      try {
        const [hrRes, wrRes] = await Promise.all([
          fetch("/api/reports/health?limit=1000", { cache: "no-store" }),
          fetch("/api/reports/water?limit=1000", { cache: "no-store" }),
        ])

        const hrJson = await hrRes.json().catch(() => ({}))
        const wrJson = await wrRes.json().catch(() => ({}))

        const hrList: any[] = Array.isArray(hrJson?.reports) ? hrJson.reports : []
        const wrList: any[] = Array.isArray(wrJson?.reports) ? wrJson.reports : []

        const activeHealth = hrList.filter((r) => (r?.status || "").toLowerCase() !== "resolved").length
        const activeWater = wrList.filter((r) => (r?.status || "").toLowerCase() !== "resolved").length

        setHealthCount(activeHealth)
        setWaterCount(activeWater)

        // No facilities table exists yet; show 0 (can be wired later when model is added)
        setFacilityCount(0)

        // Normalize values for map markers
        const normalizeSev = (s?: string) => {
          const v = (s || '').toLowerCase()
          if (v === 'medium' || v === 'moderate') return 'moderate'
          if (v === 'high' || v === 'critical') return 'high'
          return 'low'
        }
        const normalizeRisk = (s?: string) => {
          const v = (s || '').toLowerCase()
          if (v === 'unsafe' || v === 'high' || v === 'critical') return 'high'
          if (v === 'moderate') return 'moderate'
          // map 'safe' and missing to low
          return 'low'
        }

        const healthMarkers = hrList.map((r) => ({
          id: `health-${r.id}`,
          type: 'health',
          village: r.village_name || 'Unknown',
          cases: typeof r.cases === 'number' ? r.cases : undefined,
          population: undefined,
          symptoms: typeof r.symptoms === 'string' ? r.symptoms.split(',').map((s: string) => s.trim()).filter(Boolean) : [],
          severity: normalizeSev(r.severity),
          date: r.incident_date || r.created_at,
          location_lat: r.location_lat ?? null,
          location_lng: r.location_lng ?? null,
          state: r.state || null,
        }))

        const waterMarkers = wrList.map((r) => ({
          id: `water-${r.id}`,
          type: 'water',
          village: r.location || 'Unknown',
          sourceType: r.source_type || undefined,
          turbidity: r.turbidity ?? undefined,
          risk: normalizeRisk(r.risk_level),
          date: r.tested_at || r.created_at,
          location_lat: r.location_lat ?? null,
          location_lng: r.location_lng ?? null,
        }))

        let markers = [...healthMarkers, ...waterMarkers]
        setAllLocations(markers)

        // Fallback geocoding for items missing coordinates
        const missing = markers.filter(m => (m.location_lat == null || m.location_lng == null) && (m.village && m.village !== 'Unknown'))
        if (missing.length > 0 && typeof window !== 'undefined') {
          // Simple localStorage cache to avoid repeated lookups
          const cacheKey = 'vv_geo_cache_v1'
          const cache: Record<string, { lat: number; lng: number }> = (() => {
            try { return JSON.parse(localStorage.getItem(cacheKey) || '{}') } catch { return {} }
          })()

          const queryFor = (m: any) => {
            const parts = [m.village]
            if (m.state) parts.push(m.state)
            parts.push('India')
            return parts.filter(Boolean).join(', ')
          }

          const geocode = async (q: string) => {
            const cached = cache[q]
            if (cached) return cached
            try {
              const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=1`
              const res = await fetch(url, { headers: { 'Accept': 'application/json' } })
              const arr = await res.json()
              if (Array.isArray(arr) && arr[0]) {
                const lat = Number(arr[0].lat)
                const lng = Number(arr[0].lon)
                if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
                  cache[q] = { lat, lng }
                  localStorage.setItem(cacheKey, JSON.stringify(cache))
                  return { lat, lng }
                }
              }
            } catch {}
            return null
          }

          // Geocode sequentially to be polite to the service
          for (const m of missing) {
            const q = queryFor(m)
            const res = await geocode(q)
            if (res) {
              markers = markers.map((x) => x.id === m.id ? { ...x, location_lat: res.lat, location_lng: res.lng } : x)
              setAllLocations(markers)
            }
          }
        }
      } catch (e) {
        // Fail closed with zeros so UI never shows blanks
        setHealthCount(0)
        setWaterCount(0)
        setFacilityCount(0)
        setAllLocations([])
      }
    }

    fetchCounts()
    const id = setInterval(fetchCounts, 60_000)
    return () => clearInterval(id)
  }, [])

  const getMarkerColor = (item: any) => {
    if (item.type === "health") {
      switch (item.severity) {
        case "high":
          return "bg-red-500"
        case "moderate":
          return "bg-yellow-500"
        case "low":
          return "bg-green-500"
        default:
          return "bg-gray-500"
      }
    } else if (item.type === "water") {
      switch (item.risk) {
        case "high":
          return "bg-red-500"
        case "moderate":
          return "bg-yellow-500"
        case "low":
          return "bg-green-500"
        default:
          return "bg-gray-500"
      }
    } else {
      return "bg-blue-500"
    }
  }

  const getMarkerIcon = (item: any) => {
    switch (item.type) {
      case "health":
        return Activity
      case "water":
        return Droplets
      case "hospital":
        return Hospital
      default:
        return MapPin
    }
  }

  const filteredLocations = allLocations.filter((location) => {
    if (!showHealthIncidents && location.type === "health") return false
    if (!showWaterSources && location.type === "water") return false
    if (!showHealthCenters && location.type === "hospital") return false

    if (severityFilter !== "all") {
      if (location.type === "health" && location.severity !== severityFilter) return false
      if (location.type === "water" && location.risk !== severityFilter) return false
    }

    return true
  })

  return (
    <AuthGuard>
      <DashboardLayout>
        <div className="space-y-6">
          {/* Header */}
          <div className="animate-fade-in">
            <h1 className="text-3xl font-bold text-balance">Interactive Health Map</h1>
            <p className="text-muted-foreground mt-2">
              Visualize health incidents, water quality issues, and nearby health facilities
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Map Filters */}
            <Card className="lg:col-span-1 animate-slide-up">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Filter className="h-5 w-5" />
                  Map Filters
                </CardTitle>
                <CardDescription>Control what information is displayed on the map</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Layer Controls */}
                <div className="space-y-4">
                  <h4 className="font-medium">Show Layers</h4>
                  <div className="space-y-3">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="health-incidents"
                        checked={showHealthIncidents}
                        onCheckedChange={(checked) => setShowHealthIncidents(checked === true)}
                      />
                      <label htmlFor="health-incidents" className="text-sm flex items-center gap-2">
                        <Activity className="h-4 w-4 text-red-500" />
                        Health Incidents
                      </label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox id="water-sources" checked={showWaterSources} onCheckedChange={(checked) => setShowWaterSources(checked === true)} />
                      <label htmlFor="water-sources" className="text-sm flex items-center gap-2">
                        <Droplets className="h-4 w-4 text-blue-500" />
                        Water Sources
                      </label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="health-centers"
                        checked={showHealthCenters}
                        onCheckedChange={(checked) => setShowHealthCenters(checked === true)}
                      />
                      <label htmlFor="health-centers" className="text-sm flex items-center gap-2">
                        <Hospital className="h-4 w-4 text-green-500" />
                        Health Centers
                      </label>
                    </div>
                  </div>
                </div>

                {/* Severity Filter */}
                <div className="space-y-2">
                  <h4 className="font-medium">Filter by Severity</h4>
                  <Select value={severityFilter} onValueChange={setSeverityFilter}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Levels</SelectItem>
                      <SelectItem value="high">High Risk Only</SelectItem>
                      <SelectItem value="moderate">Moderate Risk Only</SelectItem>
                      <SelectItem value="low">Low Risk Only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Legend */}
                <div className="space-y-2">
                  <h4 className="font-medium">Legend</h4>
                  <div className="space-y-2 text-sm">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                      <span>High Risk</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
                      <span>Moderate Risk</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                      <span>Low Risk/Safe</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 bg-blue-500 rounded-full"></div>
                      <span>Health Facility</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Map Area */}
            <Card className="lg:col-span-3 animate-slide-up">
              <CardHeader>
                <CardTitle>Health & Water Quality Map</CardTitle>
                <CardDescription>Click on markers to view detailed information about each location</CardDescription>
              </CardHeader>
              <CardContent>
                <LeafletStyles />
                {/* Real map */}
                <LeafletMap
                  points={filteredLocations
                    .map((l: any) => ({
                      id: l.id,
                      type: l.type,
                      name: l.name,
                      village: l.village,
                      // Prefer DB coordinates if available
                      lat: l.location_lat ?? l.lat ?? null,
                      lng: l.location_lng ?? l.lng ?? null,
                      severity: l.severity,
                      risk: l.risk,
                      extra: { turbidity: l.turbidity, sourceType: l.sourceType, cases: l.cases, symptoms: l.symptoms, ph: l.ph_level },
                    }))}
                />
              </CardContent>
            </Card>
          </div>

          {/* Location Details */}
          {selectedLocation && (
            <Card className="animate-slide-up">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {selectedLocation.type === "health" && <Activity className="h-5 w-5" />}
                  {selectedLocation.type === "water" && <Droplets className="h-5 w-5" />}
                  {selectedLocation.type === "hospital" && <Hospital className="h-5 w-5" />}
                  {selectedLocation.village || selectedLocation.name}
                </CardTitle>
                <CardDescription>Detailed information about this location</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {/* Health Incident Details */}
                  {selectedLocation.type === "health" && (
                    <>
                      <div className="space-y-2">
                        <h4 className="font-medium flex items-center gap-2">
                          <Users className="h-4 w-4" />
                          Cases & Population
                        </h4>
                        <p className="text-sm text-muted-foreground">
                          <strong>{selectedLocation.cases}</strong> reported cases
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Village population: <strong>{selectedLocation.population}</strong>
                        </p>
                        <Badge
                          variant={
                            selectedLocation.severity === "high"
                              ? "destructive"
                              : selectedLocation.severity === "moderate"
                                ? "default"
                                : "secondary"
                          }
                        >
                          {selectedLocation.severity} severity
                        </Badge>
                      </div>

                      <div className="space-y-2">
                        <h4 className="font-medium">Symptoms Reported</h4>
                        <div className="flex flex-wrap gap-1">
                          {selectedLocation.symptoms.map((symptom: string) => (
                            <Badge key={symptom} variant="outline" className="text-xs">
                              {symptom}
                            </Badge>
                          ))}
                        </div>
                        <p className="text-xs text-muted-foreground">Reported on {selectedLocation.date}</p>
                      </div>
                    </>
                  )}

                  {/* Water Source Details */}
                  {selectedLocation.type === "water" && (
                    <>
                      <div className="space-y-2">
                        <h4 className="font-medium">Water Quality</h4>
                        <p className="text-sm text-muted-foreground">
                          Source Type: <strong>{selectedLocation.sourceType}</strong>
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Turbidity: <strong>{selectedLocation.turbidity} NTU</strong>
                        </p>
                        <Badge
                          variant={
                            selectedLocation.risk === "high"
                              ? "destructive"
                              : selectedLocation.risk === "moderate"
                                ? "default"
                                : "secondary"
                          }
                        >
                          {selectedLocation.risk} risk
                        </Badge>
                      </div>

                      <div className="space-y-2">
                        <h4 className="font-medium">Test Information</h4>
                        <p className="text-xs text-muted-foreground">Last tested on {selectedLocation.date}</p>
                        <Button size="sm" variant="outline">
                          Schedule Retest
                        </Button>
                      </div>
                    </>
                  )}

                  {/* Health Center Details */}
                  {selectedLocation.type === "hospital" && (
                    <>
                      <div className="space-y-2">
                        <h4 className="font-medium flex items-center gap-2">
                          <Phone className="h-4 w-4" />
                          Contact Information
                        </h4>
                        <p className="text-sm text-muted-foreground">{selectedLocation.contact}</p>
                        <Button size="sm" variant="outline">
                          Call Now
                        </Button>
                      </div>

                      <div className="space-y-2">
                        <h4 className="font-medium">Available Services</h4>
                        <div className="flex flex-wrap gap-1">
                          {selectedLocation.services.map((service: string) => (
                            <Badge key={service} variant="outline" className="text-xs">
                              {service}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  {/* Common Actions */}
                  <div className="space-y-2">
                    <h4 className="font-medium">Actions</h4>
                    <div className="flex flex-col gap-2">
                      <Button size="sm" variant="outline">
                        Get Directions
                      </Button>
                      {selectedLocation.type !== "hospital" && (
                        <Button size="sm" variant="outline">
                          Report Issue
                        </Button>
                      )}
                      <Button size="sm" variant="outline">
                        Share Location
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Summary Statistics */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="animate-slide-up">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active Health Incidents</CardTitle>
                <Activity className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{healthCount ?? "—"}</div>
                <p className="text-xs text-muted-foreground">{healthCount == null ? "Loading…" : healthCount === 0 ? "No active incidents" : "Active incidents"}</p>
              </CardContent>
            </Card>

            <Card className="animate-slide-up">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Water Sources Monitored</CardTitle>
                <Droplets className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{waterCount ?? "—"}</div>
                <p className="text-xs text-muted-foreground">{waterCount == null ? "Loading…" : waterCount === 0 ? "No active sources" : "Active sources"}</p>
              </CardContent>
            </Card>

            <Card className="animate-slide-up">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Health Facilities</CardTitle>
                <Hospital className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{facilityCount ?? "—"}</div>
                <p className="text-xs text-muted-foreground">{facilityCount == null ? "Loading…" : facilityCount === 0 ? "No facilities configured" : "Facilities connected"}</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </DashboardLayout>
    </AuthGuard>
  )
}
