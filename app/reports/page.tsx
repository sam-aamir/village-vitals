"use client"

import { useEffect, useMemo, useState } from "react"
import { AuthGuard } from "@/components/auth-guard"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Activity, Droplets, Search, Filter, Download, Eye, Calendar, MapPin, Users } from "lucide-react"
import Link from "next/link"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatIST, formatISTDate, formatISTSmart } from "@/lib/utils"

// Data loaded from backend
const initialHealth: Array<any> = []
const initialWater: Array<any> = []

export default function ReportsPage() {
  const [searchTerm, setSearchTerm] = useState("")
  const [filterState, setFilterState] = useState("all")
  const [filterStatus, setFilterStatus] = useState("all")
  const [healthReports, setHealthReports] = useState<any[]>(initialHealth)
  const [waterReports, setWaterReports] = useState<any[]>(initialWater)
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<{ type: 'health' | 'water'; data: any } | null>(null)

  useEffect(() => {
    const load = async () => {
      try {
        const [h, w] = await Promise.all([
          fetch('/api/reports/health?limit=50', { cache: 'no-store' }),
          fetch('/api/reports/water?limit=50', { cache: 'no-store' }),
        ])
        if (h.ok) {
          const hj = await h.json()
          setHealthReports(hj.reports || [])
        }
        if (w.ok) {
          const wj = await w.json()
          setWaterReports(wj.reports || [])
        }
      } catch (e) {
        console.error('Failed to load reports', e)
      }
    }
    load()
  }, [])

  const matchesSearch = (text: string) => text?.toLowerCase().includes(searchTerm.toLowerCase())
  const healthFiltered = useMemo(() => {
    return (healthReports || []).filter((r: any) => {
  const okSearch = !searchTerm || matchesSearch(r.village_name || '') || matchesSearch(r.symptoms || '') || matchesSearch(r.submitter_identifier || '') || matchesSearch(r.submitter_name || '')
      const okState = filterState === 'all' || (r.state && r.state.toLowerCase() === filterState)
      const okStatus = filterStatus === 'all' || (r.status && r.status === filterStatus)
      return okSearch && okState && okStatus
    })
  }, [healthReports, searchTerm, filterState, filterStatus])
  const waterFiltered = useMemo(() => {
    return (waterReports || []).filter((r: any) => {
      const okSearch = !searchTerm || matchesSearch(r.location || '')
      const okState = filterState === 'all' || (r.state && r.state.toLowerCase() === filterState)
      const okStatus = filterStatus === 'all' || (r.status && r.status === filterStatus)
      return okSearch && okState && okStatus
    })
  }, [waterReports, searchTerm, filterState, filterStatus])

  const openDetails = (type: 'health' | 'water', data: any) => {
    setSelected({ type, data })
    setOpen(true)
  }

  const deleteSelected = async () => {
    if (!selected) return
    const endpoint = selected.type === 'health' ? '/api/reports/health' : '/api/reports/water'
    const id = selected.data.id
    const res = await fetch(`${endpoint}?id=${id}`, { method: 'DELETE' })
    if (res.ok) {
      if (selected.type === 'health') setHealthReports((prev) => prev.filter((r) => r.id !== id))
      else setWaterReports((prev) => prev.filter((r) => r.id !== id))
      setOpen(false)
      setSelected(null)
    } else {
      alert('Failed to delete report')
    }
  }

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "high":
        return "destructive"
      case "moderate":
        return "default"
      case "low":
        return "secondary"
      default:
        return "secondary"
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "destructive"
      case "under-review":
        return "default"
      case "resolved":
        return "secondary"
      case "safe":
        return "secondary"
      case "monitoring":
        return "default"
      default:
        return "secondary"
    }
  }

  return (
    <AuthGuard>
      <DashboardLayout>
        <div className="space-y-8">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="animate-fade-in">
              <h1 className="text-3xl font-bold">Reports & Data</h1>
              <p className="text-muted-foreground mt-2">View and manage all health and water quality reports</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline">
                <Download className="h-4 w-4 mr-2" />
                Export Data
              </Button>
              <Button asChild>
                <Link href="/health-report">
                  <Activity className="h-4 w-4 mr-2" />
                  New Report
                </Link>
              </Button>
            </div>
          </div>

          {/* Filters */}
          <Card className="animate-slide-up">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Filter className="h-5 w-5" />
                Filters & Search
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search by village, symptoms, or reporter..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <Select value={filterState} onValueChange={setFilterState}>
                  <SelectTrigger className="w-full sm:w-48">
                    <SelectValue placeholder="Filter by state" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All States</SelectItem>
                    <SelectItem value="arunachal-pradesh">Arunachal Pradesh</SelectItem>
                    <SelectItem value="assam">Assam</SelectItem>
                    <SelectItem value="manipur">Manipur</SelectItem>
                    <SelectItem value="meghalaya">Meghalaya</SelectItem>
                    <SelectItem value="mizoram">Mizoram</SelectItem>
                    <SelectItem value="nagaland">Nagaland</SelectItem>
                    <SelectItem value="sikkim">Sikkim</SelectItem>
                    <SelectItem value="tripura">Tripura</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={filterStatus} onValueChange={setFilterStatus}>
                  <SelectTrigger className="w-full sm:w-48">
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="under-review">Under Review</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Reports Tabs */}
          <Tabs defaultValue="health" className="space-y-6">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger
                value="health"
                className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary"
              >
                <Activity className="h-4 w-4" />
                Health Reports
              </TabsTrigger>
              <TabsTrigger
                value="water"
                className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary"
              >
                <Droplets className="h-4 w-4" />
                Water Quality
              </TabsTrigger>
            </TabsList>

            {/* Health Reports */}
            <TabsContent value="health" className="space-y-4">
              {healthFiltered.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground border rounded-lg text-center">No health reports yet.</div>
              ) : (
                <div className="space-y-4">
                  {healthFiltered.map((report) => (
                    <Card key={report.id} className="cursor-pointer" onClick={() => openDetails('health', report)}>
                      <CardContent className="p-4">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                          <div>
                            <h3 className="font-semibold">{report.village_name || 'Unknown'}</h3>
                            <p className="text-sm text-muted-foreground">Submitted {formatIST(report.created_at)}</p>
                            <div className="flex gap-2 mt-2 flex-wrap">
                              {(report.symptoms ? String(report.symptoms).split(',').map((s: string) => s.trim()) : []).filter(Boolean).map((symptom: string) => (
                                <Badge key={symptom} variant="outline" className="text-xs">
                                  {symptom}
                                </Badge>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <Badge variant={report.severity === "high" ? "destructive" : report.severity === "medium" ? "default" : "secondary"}>
                              {report.severity}
                            </Badge>
                            <Badge variant={report.status === "resolved" ? "outline" : "default"}>{report.status}</Badge>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            {/* Water Quality Reports */}
            <TabsContent value="water" className="space-y-4">
              {waterFiltered.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground border rounded-lg text-center">No water reports yet.</div>
              ) : (
                <div className="space-y-4">
                  {waterFiltered.map((report) => (
                    <Card key={report.id} className="cursor-pointer" onClick={() => openDetails('water', report)}>
                      <CardContent className="p-4">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                          <div>
                            <h3 className="font-semibold">{report.location || 'Unknown'}</h3>
                            <p className="text-sm text-muted-foreground">Submitted {formatIST(report.created_at)}</p>
                            <div className="text-sm text-muted-foreground mt-2">Turbidity: {report.turbidity ?? '—'} NTU</div>
                          </div>
                          <div className="flex items-center gap-3">
                            <Badge
                              variant={
                                (report.contamination_level === 'unsafe' || report.contamination_level === 'critical') ? 'destructive' :
                                report.contamination_level === 'moderate' ? 'default' : 'secondary'
                              }
                            >
                              {report.contamination_level}
                            </Badge>
                            <Badge variant={report.status === "resolved" ? "outline" : "default"}>{report.status}</Badge>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {selected?.type === 'health' ? 'Health Report Details' : 'Water Report Details'}
                </DialogTitle>
                <DialogDescription>
                  View full details and optionally delete this report.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                {selected?.type === 'health' && (
                  <>
                    <div><strong>Village:</strong> {selected.data.village_name || 'Unknown'}</div>
                    <div><strong>State:</strong> {selected.data.state || '—'}</div>
                    <div><strong>Cases:</strong> {selected.data.cases ?? '—'}</div>
                    <div><strong>Severity:</strong> {selected.data.severity}</div>
                    <div><strong>Status:</strong> {selected.data.status}</div>
                    <div><strong>Symptoms:</strong> {selected.data.symptoms || '—'}</div>
                    <div><strong>Additional Notes:</strong> {selected.data.description || '—'}</div>
                    <div><strong>Submitter Name:</strong> {selected.data.submitter_name || '—'}</div>
                    <div><strong>Submitter ID:</strong> {selected.data.submitter_identifier || '—'}</div>
                    <div><strong>Contact Info:</strong> {selected.data.contact_info || '—'}</div>
                    <div><strong>Incident Date:</strong> {selected.data.incident_date ? formatISTDate(selected.data.incident_date) : '—'}</div>
                    <div><strong>Created:</strong> {formatIST(selected.data.created_at)}</div>
                  </>
                )}
                {selected?.type === 'water' && (
                  <>
                    <div><strong>Location:</strong> {selected.data.location || 'Unknown'}</div>
                    <div><strong>Source Type:</strong> {selected.data.source_type || '—'}</div>
                    <div><strong>Submitted At:</strong> {selected.data.created_at ? formatIST(selected.data.created_at) : '—'}</div>
                    <div><strong>Tested At:</strong> {selected.data.tested_at ? formatISTDate(selected.data.tested_at) : '—'}</div>
                    <div><strong>GPS:</strong> {
                      (selected.data.location_lat != null && selected.data.location_lng != null)
                        ? `${Number(selected.data.location_lat).toFixed(5)}, ${Number(selected.data.location_lng).toFixed(5)}`
                        : '—'
                    }</div>
                    <div><strong>pH:</strong> {selected.data.ph_level ?? '—'}</div>
                    <div><strong>Turbidity:</strong> {selected.data.turbidity ?? '—'} NTU</div>
                    <div><strong>TDS:</strong> {selected.data.tds ?? '—'} mg/L</div>
                    <div><strong>Chloride:</strong> {selected.data.chloride ?? '—'} mg/L</div>
                    <div><strong>Coliform:</strong> {selected.data.coliform ?? '—'} CFU/mL</div>
                    <div><strong>BOD:</strong> {selected.data.bod ?? '—'} mg/L</div>
                    <div><strong>COD:</strong> {selected.data.cod ?? '—'} mg/L</div>
                    <div><strong>Nitrate:</strong> {selected.data.nitrate ?? '—'} mg/L</div>
                    <div><strong>Risk Level:</strong> {selected.data.risk_level || '—'}</div>
                    <div><strong>Risk Probability:</strong> {selected.data.risk_probability ?? '—'}</div>
                    <div><strong>Risk Confidence:</strong> {selected.data.risk_confidence ?? '—'}</div>
                    <div><strong>Contamination:</strong> {selected.data.contamination_level}</div>
                    <div><strong>Status:</strong> {selected.data.status}</div>
                    <div><strong>Notes:</strong> {selected.data.notes || '—'}</div>
                    <div><strong>Created:</strong> {formatIST(selected.data.created_at)}</div>
                  </>
                )}
              </div>
              <DialogFooter className="justify-between">
                <Button variant="destructive" onClick={deleteSelected}>Delete</Button>
                <Button variant="outline" onClick={() => setOpen(false)}>Close</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </DashboardLayout>
    </AuthGuard>
  )
}
