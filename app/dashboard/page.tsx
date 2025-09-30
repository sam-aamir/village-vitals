"use client"

import { useEffect, useState } from "react"
import { AuthGuard } from "@/components/auth-guard"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Activity, Droplets, AlertTriangle, Users, MapPin, BookOpen, Plus, Eye } from "lucide-react"
import Link from "next/link"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts"
import { formatIST, formatISTDate } from "@/lib/utils"

// Active alerts placeholder for now
const activeAlerts: any[] = []

export default function DashboardPage() {
  const [recentReports, setRecentReports] = useState<any[]>([])
  const [totalReports, setTotalReports] = useState<number | null>(null)
  const [waterReportsCount, setWaterReportsCount] = useState<number | null>(null)
  const [healthTrendsData, setHealthTrendsData] = useState<Array<{ month: string; cases: number; recovered: number }>>([])
  const [waterQualityData, setWaterQualityData] = useState<Array<{ name: string; value: number; color: string }>>([])

  useEffect(() => {
    const load = async () => {
      try {
        // Fetch enough rows for meaningful charts (limit=100) and reuse for recent lists
        const [healthRes, waterRes] = await Promise.all([
          fetch('/api/reports/health?limit=100', { cache: 'no-store' }),
          fetch('/api/reports/water?limit=100', { cache: 'no-store' }),
        ])

        const healthJson = healthRes.ok ? await healthRes.json() : { reports: [] }
        const waterJson = waterRes.ok ? await waterRes.json() : { reports: [] }

        const healthListAll = (healthJson.reports || [])
        const waterListAll = (waterJson.reports || [])

        // Build recent lists (top 5 each) for activity section
        const healthList = healthListAll.slice(0, 5).map((r: any) => ({
          id: `h-${r.id}`,
          type: 'Health Report',
          village: r.village_name ?? 'Unknown',
          cases: '—',
          symptoms: r.symptoms ?? '—',
          severity: (r.severity === 'medium' ? 'moderate' : r.severity) ?? 'low',
          created_at: r.created_at,
          date: formatIST(r.created_at),
        }))

        const mapRisk = (level?: string) => {
          const v = (level || '').toLowerCase()
          if (v === 'safe') return 'low'
          if (v === 'moderate') return 'moderate'
          if (v === 'unsafe' || v === 'critical') return 'high'
          return 'moderate'
        }

        const waterList = waterListAll.slice(0, 5).map((r: any) => ({
          id: `w-${r.id}`,
          type: 'Water Quality',
          village: r.location ?? 'Unknown',
          turbidity: r.turbidity ?? '—',
          risk: mapRisk(r.contamination_level || r.risk_level),
          created_at: r.created_at,
          date: formatIST(r.created_at),
        }))

        // Combine and sort by date desc (best-effort)
        const combined = [...healthList, ...waterList]
        combined.sort((a: any, b: any) => {
          const da = new Date(a.created_at).getTime()
          const db = new Date(b.created_at).getTime()
          return db - da
        })

        setRecentReports(combined)
        setTotalReports(healthListAll.length + waterListAll.length)
        setWaterReportsCount(waterListAll.length)

        // ----- Build Health Trends (monthly) -----
        const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
        const labelFor = (key: string) => {
          const [y, m] = key.split('-').map(Number)
          const dt = new Date(Date.UTC(y, (m || 1) - 1, 1))
          return dt.toLocaleString('en-US', { month: 'short', year: 'numeric' })
        }

        const trendMap = new Map<string, { cases: number; recovered: number }>()
        for (const r of healthListAll) {
          const when = r.incident_date ? new Date(r.incident_date) : new Date(r.created_at)
          const key = monthKey(when)
          const prev = trendMap.get(key) || { cases: 0, recovered: 0 }
          const cases = Number(r.cases ?? 0)
          // If status is explicitly 'recovered', count them; otherwise 0.
          const recovered = (String(r.status || '').toLowerCase() === 'recovered') ? cases : 0
          trendMap.set(key, { cases: prev.cases + (Number.isFinite(cases) ? cases : 0), recovered: prev.recovered + recovered })
        }
        const trendArr = Array.from(trendMap.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-6) // last 6 months
          .map(([key, val]) => ({ month: labelFor(key), cases: val.cases, recovered: val.recovered }))
        setHealthTrendsData(trendArr)

        // ----- Build Water Quality Distribution -----
        const counts: Record<'safe' | 'moderate' | 'unsafe' | 'critical', number> = { safe: 0, moderate: 0, unsafe: 0, critical: 0 }
        const normalizeLevel = (lvl?: string): 'safe' | 'moderate' | 'unsafe' | 'critical' => {
          const v = String(lvl || '').toLowerCase()
          if (v === 'safe' || v === 'low') return 'safe'
          if (v === 'moderate' || v === 'medium') return 'moderate'
          if (v === 'unsafe' || v === 'high') return 'unsafe'
          if (v === 'critical') return 'critical'
          return 'moderate'
        }
        for (const r of waterListAll) {
          const cat = normalizeLevel(r.contamination_level || r.risk_level)
          counts[cat] = (counts[cat] || 0) + 1
        }
        const total = Object.values(counts).reduce((a, b) => a + b, 0)
        if (total > 0) {
          type Key = 'safe' | 'moderate' | 'unsafe' | 'critical'
          const data = [
            { name: 'Safe', key: 'safe' as Key, color: '#22c55e' },
            { name: 'Moderate', key: 'moderate' as Key, color: '#eab308' },
            { name: 'Unsafe', key: 'unsafe' as Key, color: '#ef4444' },
            { name: 'Critical', key: 'critical' as Key, color: '#8b5cf6' },
          ]
            .filter(d => counts[d.key] > 0)
            .map(d => ({ name: d.name, value: Math.round((counts[d.key] / total) * 100), color: d.color }))
          setWaterQualityData(data)
        } else {
          setWaterQualityData([])
        }
      } catch (e) {
        console.error('Failed to load dashboard reports', e)
      }
    }
    load()
    const id = setInterval(load, 60_000)
    return () => clearInterval(id)
  }, [])
  return (
    <AuthGuard>
      <DashboardLayout>
        <div className="space-y-8">
          {/* Welcome Section */}
          <div className="animate-fade-in">
            <h1 className="text-3xl font-bold text-balance">Welcome to VillageVitals</h1>
            <p className="text-muted-foreground mt-2">
              Monitor community health and water quality across rural villages
            </p>
          </div>

          {/* Overview Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <Card className="animate-slide-up">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Reports</CardTitle>
                <Activity className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{totalReports ?? '—'}</div>
                <p className="text-xs text-muted-foreground">{totalReports != null ? 'Last 5 per type' : 'Awaiting data'}</p>
              </CardContent>
            </Card>

            <Card className="animate-slide-up">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Water Sources</CardTitle>
                <Droplets className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{waterReportsCount ?? '—'}</div>
                <p className="text-xs text-muted-foreground">{waterReportsCount != null ? 'Recent water reports' : 'Awaiting data'}</p>
              </CardContent>
            </Card>

            <Card className="animate-slide-up">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active Alerts</CardTitle>
                <AlertTriangle className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">—</div>
                <p className="text-xs text-muted-foreground">Awaiting data</p>
              </CardContent>
            </Card>

            <Card className="animate-slide-up">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Villages Connected</CardTitle>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">—</div>
                <p className="text-xs text-muted-foreground">Awaiting data</p>
              </CardContent>
            </Card>
          </div>

          {/* Quick Actions */}
          <Card className="animate-slide-up">
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
              <CardDescription>Common tasks and shortcuts for health monitoring</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Button asChild className="h-auto p-4 flex flex-col gap-2">
                  <Link href="/health-report">
                    <Plus className="h-6 w-6" />
                    <span className="text-sm">Submit Report</span>
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-auto p-4 flex flex-col gap-2 bg-transparent">
                  <Link href="/water-quality">
                    <Droplets className="h-6 w-6" />
                    <span className="text-sm">Water Quality</span>
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-auto p-4 flex flex-col gap-2 bg-transparent">
                  <Link href="/health-map">
                    <MapPin className="h-6 w-6" />
                    <span className="text-sm">Health Map</span>
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-auto p-4 flex flex-col gap-2 bg-transparent">
                  <Link href="/education">
                    <BookOpen className="h-6 w-6" />
                    <span className="text-sm">Education</span>
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Charts Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Health Trends Chart */}
            <Card className="animate-slide-up">
              <CardHeader>
                <CardTitle>Health Trends</CardTitle>
                <CardDescription>Monthly health cases and recovery rates</CardDescription>
              </CardHeader>
              <CardContent>
                {healthTrendsData.length === 0 ? (
                  <div className="p-6 text-sm text-muted-foreground border rounded-lg text-center">
                    No trend data available yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={healthTrendsData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="cases" fill="hsl(var(--chart-1))" name="Cases" />
                      <Bar dataKey="recovered" fill="hsl(var(--chart-2))" name="Recovered" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            {/* Water Quality Distribution */}
            <Card className="animate-slide-up">
              <CardHeader>
                <CardTitle>Water Quality Distribution</CardTitle>
                <CardDescription>Current status of water sources</CardDescription>
              </CardHeader>
              <CardContent>
                {waterQualityData.length === 0 ? (
                  <div className="p-6 text-sm text-muted-foreground border rounded-lg text-center">
                    No water quality distribution data yet.
                  </div>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={waterQualityData}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={100}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {waterQualityData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="flex justify-center gap-4 mt-4">
                      {waterQualityData.map((item, index) => (
                        <div key={index} className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                          <span className="text-sm">
                            {item.name}: {item.value}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Recent Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recent Reports */}
            <Card className="animate-slide-up">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Reports</CardTitle>
                  <CardDescription>Latest health and water quality submissions</CardDescription>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/reports">
                    <Eye className="h-4 w-4 mr-2" />
                    View All
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {recentReports.length === 0 ? (
                  <div className="p-6 text-sm text-muted-foreground border rounded-lg text-center">
                    No recent reports yet.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {recentReports.map((report) => (
                      <div key={report.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                            {report.type === "Health Report" ? (
                              <Activity className="h-5 w-5 text-primary" />
                            ) : (
                              <Droplets className="h-5 w-5 text-primary" />
                            )}
                          </div>
                          <div>
                            <p className="font-medium">{report.village}</p>
                            <p className="text-sm text-muted-foreground">
                              {report.type === "Health Report"
                                ? `${report.cases} cases - ${report.symptoms}`
                                : `Turbidity: ${report.turbidity} NTU`}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <Badge
                            variant={
                              report.type === "Health Report"
                                ? report.severity === "high"
                                  ? "destructive"
                                  : report.severity === "moderate"
                                    ? "default"
                                    : "secondary"
                                : report.risk === "high"
                                  ? "destructive"
                                  : report.risk === "moderate"
                                    ? "default"
                                    : "secondary"
                            }
                          >
                            {report.type === "Health Report" ? report.severity : report.risk}
                          </Badge>
                          <p className="text-xs text-muted-foreground mt-1">{report.date}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Active Alerts */}
            <Card className="animate-slide-up">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Active Alerts</CardTitle>
                  <CardDescription>Current health and safety alerts</CardDescription>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/alerts">
                    <Eye className="h-4 w-4 mr-2" />
                    Manage
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {activeAlerts.length === 0 ? (
                  <div className="p-6 text-sm text-muted-foreground border rounded-lg text-center">
                    No active alerts.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activeAlerts.map((alert) => (
                      <div key={alert.id} className="flex items-center justify-between p-3 border rounded-lg">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                              alert.severity === "high" ? "bg-red-100" : "bg-yellow-100"
                            }`}
                          >
                            <AlertTriangle
                              className={`h-5 w-5 ${alert.severity === "high" ? "text-red-600" : "text-yellow-600"}`}
                            />
                          </div>
                          <div>
                            <p className="font-medium">{alert.title}</p>
                            <p className="text-sm text-muted-foreground">{alert.village}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <Badge variant={alert.severity === "high" ? "destructive" : "default"}>{alert.severity}</Badge>
                          <p className="text-xs text-muted-foreground mt-1">{alert.date}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </DashboardLayout>
    </AuthGuard>
  )
}
