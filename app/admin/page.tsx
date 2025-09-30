"use client"

import { useEffect, useState } from "react"
import { AuthGuard } from "@/components/auth-guard"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import {
  Users,
  Download,
  Filter,
  Search,
  Plus,
  Edit,
  Trash2,
  AlertTriangle,
  Activity,
  Droplets,
  FileText,
  Send,
  Eye,
  Settings,
  BarChart3,
} from "lucide-react"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts"
import { formatIST, formatISTSmart } from "@/lib/utils"

// Stats and reports will be fetched from backend

const usersData: Array<any> = []

// Alerts type and chart placeholder (charts will be populated from live data)
type AlertItem = {
  id: number
  title: string
  message: string
  severity: 'low' | 'moderate' | 'high'
  status: 'active' | 'resolved'
  created_at: string
  location?: string | null
}

type ChartItem = { month: string; health: number; water: number; resolved: number }

export default function AdminPage() {
  const [systemStats, setSystemStats] = useState<{ totalUsers: number; activeReports: number; pendingAlerts: number; dataIntegrity: number } | null>(null)
  const [reportsData, setReportsData] = useState<any[]>([])
  const [reportsLoaded, setReportsLoaded] = useState(false)
  const [usersData, setUsersData] = useState<any[]>([])
  const [chartData, setChartData] = useState<ChartItem[]>([])
  const [stateFilter, setStateFilter] = useState("all")
  const [districtFilter, setDistrictFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedAlert, setSelectedAlert] = useState<any>(null)
  const [isCreateAlertOpen, setIsCreateAlertOpen] = useState(false)
  const [newAlert, setNewAlert] = useState<{ title: string; message: string; severity?: string; villages?: string }>({ title: '', message: '' })
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [alertsLoaded, setAlertsLoaded] = useState(false)
  
  // Helpers to refresh lists
  const refreshUsers = async () => {
    try {
      const res = await fetch('/api/admin/users?limit=200', { cache: 'no-store' })
      const json = res.ok ? await res.json() : { users: [] }
      setUsersData(json.users || [])
    } catch (e) {
      console.error('Refresh users failed', e)
    }
  }
  const refreshAlerts = async () => {
    try {
      const res = await fetch('/api/alerts?limit=100', { cache: 'no-store' })
      const json = res.ok ? await res.json() : { alerts: [] }
      setAlerts(json.alerts || [])
    } catch (e) {
      console.error('Refresh alerts failed', e)
    }
  }

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/admin/stats', { cache: 'no-store' })
        const json = res.ok ? await res.json() : null
        if (json?.stats) setSystemStats(json.stats)
      } catch (e) {
        console.error('Failed to load admin stats', e)
      }
    }
    load()
    const id = setInterval(load, 60_000)
    return () => clearInterval(id)
  }, [])

  // Load latest reports (health + water) and keep updated
  useEffect(() => {
    const loadReports = async () => {
      try {
        const [healthRes, waterRes] = await Promise.all([
          fetch('/api/reports/health?limit=100', { cache: 'no-store' }),
          fetch('/api/reports/water?limit=100', { cache: 'no-store' }),
        ])
        const healthJson = healthRes.ok ? await healthRes.json() : { reports: [] }
        const waterJson = waterRes.ok ? await waterRes.json() : { reports: [] }

        const normalizeSeverity = (sev?: string) => {
          const s = String(sev || '').toLowerCase()
          if (s === 'medium') return 'moderate'
          return s || 'low'
        }
        const mapRisk = (level?: string) => {
          const v = (level || '').toLowerCase()
          if (v === 'safe') return 'low'
          if (v === 'moderate') return 'moderate'
          if (v === 'unsafe' || v === 'high' || v === 'critical') return 'high'
          return 'moderate'
        }

  const health = (healthJson.reports || []).map((r: any) => ({
          kind: 'health' as const,
          id: r.id,
          village: r.village_name ?? 'Unknown',
          district: r.district ?? '-',
          state: r.state ?? '-',
          cases: r.cases ?? 0,
          turbidity: undefined,
          severity: normalizeSeverity(r.severity),
          risk: undefined,
          status: r.status ?? 'active',
          created_at: r.created_at,
          incident_date: r.incident_date,
          date: formatISTSmart(r.incident_date || r.created_at),
          type: 'Health',
        }))

  const water = (waterJson.reports || []).map((r: any) => ({
          kind: 'water' as const,
          id: r.id,
          village: r.location ?? 'Unknown',
          district: '-',
          state: '-',
          cases: undefined,
          turbidity: r.turbidity ?? '—',
          severity: undefined,
          risk: mapRisk(r.contamination_level || r.risk_level),
          status: r.status ?? 'active',
          created_at: r.created_at,
          tested_at: r.tested_at,
          date: formatISTSmart(r.tested_at || r.created_at),
          type: 'Water',
        }))

  const combined = [...health, ...water].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  setReportsData(combined)
  setReportsLoaded(true)
      } catch (e) {
        console.error('Failed to load admin reports', e)
      }
    }
    loadReports()
    const id = setInterval(loadReports, 60_000)
    return () => clearInterval(id)
  }, [])

  // Fallback: if API stats are unavailable, derive stats from currently loaded lists
  useEffect(() => {
    const totalUsers = Array.isArray(usersData) ? usersData.length : 0
    const activeReports = Array.isArray(reportsData)
      ? reportsData.filter(r => String(r.status || '').toLowerCase() === 'active').length
      : 0
    const pendingAlerts = Array.isArray(alerts)
      ? alerts.filter(a => String(a.status || '').toLowerCase() === 'active').length
      : 0
    // Simple integrity proxy: proportion of entries with meaningful details
    const totalReports = Array.isArray(reportsData) ? reportsData.length : 0
    let good = 0
    if (totalReports > 0) {
      for (const r of reportsData) {
        if ((r.type === 'Health' || r.kind === 'health') && (r.cases != null)) good += 1
        else if ((r.type === 'Water' || r.kind === 'water') && (r.turbidity != null && r.turbidity !== '—')) good += 1
      }
    }
    const dataIntegrity = totalReports > 0 ? Math.round((good / totalReports) * 100) : 100

    // If API has not populated yet or values are missing, set from fallback
    setSystemStats(prev => {
      const next = {
        totalUsers: prev?.totalUsers ?? totalUsers,
        activeReports: prev?.activeReports ?? activeReports,
        pendingAlerts: prev?.pendingAlerts ?? pendingAlerts,
        dataIntegrity: prev?.dataIntegrity ?? dataIntegrity,
      }
      return next
    })
  }, [usersData, reportsData, alerts])

  // Build analytics chart data from reports
  useEffect(() => {
    // We have combined reportsData with both health and water entries
    // Aggregate last 6 months by month label
    const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`
    const monthLabel = (d: Date) => d.toLocaleString('en-IN', { month: 'short', year: '2-digit', timeZone: 'Asia/Kolkata' })

    const now = new Date()
  const buckets = new Map<string, { label: string; health: number; water: number; resolved: number }>()
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = monthKey(d)
      buckets.set(key, { label: monthLabel(d), health: 0, water: 0, resolved: 0 })
    }

    for (const r of reportsData) {
      const eventDate = r.tested_at || r.incident_date || r.created_at || r.date || Date.now()
      const d = new Date(eventDate)
      const key = monthKey(new Date(d.getFullYear(), d.getMonth(), 1))
      if (!buckets.has(key)) continue
      const b = buckets.get(key)!
      if (r.kind === 'health' || r.type === 'Health') b.health += 1
      else if (r.kind === 'water' || r.type === 'Water') b.water += 1
      const status = (r.status || '').toLowerCase()
      if (status === 'resolved') b.resolved += 1
    }

    const items: ChartItem[] = Array.from(buckets.entries()).map(([key, v]) => ({ month: v.label, health: v.health, water: v.water, resolved: v.resolved }))
    setChartData(items)
  }, [reportsData])

  // Load Users list for Users tab, and we can also use it to show an exact count in the card
  useEffect(() => {
    const loadUsers = async () => {
      try {
        const res = await fetch('/api/admin/users?limit=200', { cache: 'no-store' })
        const json = res.ok ? await res.json() : { users: [] }
        setUsersData(json.users || [])
      } catch (e) {
        console.error('Failed to load users', e)
      }
    }
    loadUsers()
    const id = setInterval(loadUsers, 60_000)
    return () => clearInterval(id)
  }, [])

  // Load Alerts list and keep updated
  useEffect(() => {
    const loadAlerts = async () => {
      try {
        const res = await fetch('/api/alerts?limit=100', { cache: 'no-store' })
        const json = res.ok ? await res.json() : { alerts: [] }
  setAlerts(json.alerts || [])
  setAlertsLoaded(true)
      } catch (e) {
        console.error('Failed to load alerts', e)
      }
    }
    loadAlerts()
    const id = setInterval(loadAlerts, 60_000)
    return () => clearInterval(id)
  }, [])

  const handleExportData = (format: "excel" | "pdf") => {
    // Simulate data export
    console.log(`Exporting data as ${format}`)
    alert(`Data exported as ${format.toUpperCase()}`)
  }

  // Users CRUD
  const handleAddUser = async () => {
    const email = window.prompt('Enter user email:')
    if (!email) return
    const role = window.prompt('Enter role (admin | health-worker | community):', 'community') || 'community'
    const first_name = window.prompt('First name (optional):') || ''
    const last_name = window.prompt('Last name (optional):') || ''
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, role, first_name, last_name })
      })
      if (!res.ok) throw new Error('Failed')
      await refreshUsers()
      window.alert('User added')
    } catch (e) {
      console.error('Add user failed', e)
      window.alert('Failed to add user')
    }
  }
  const handleEditUser = async (user: any) => {
    const role = window.prompt('Update role (admin | health-worker | community):', user.role || 'community')
    if (role == null) return
    const verifiedStr = window.prompt('Verified? (yes/no):', (user.is_verified ? 'yes' : 'no'))
    const is_verified = (verifiedStr || '').toLowerCase().startsWith('y')
    try {
      const res = await fetch('/api/admin/users', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: user.id, role, is_verified }) })
      if (!res.ok) throw new Error('Failed')
      await refreshUsers()
      window.alert('User updated')
    } catch (e) {
      console.error('Update user failed', e)
      window.alert('Failed to update user')
    }
  }
  const handleDeleteUser = async (user: any) => {
    if (!window.confirm(`Delete user ${user.email}?`)) return
    try {
      const res = await fetch(`/api/admin/users?id=${user.id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Failed')
      await refreshUsers()
      window.alert('User deleted')
    } catch (e) {
      console.error('Delete user failed', e)
      window.alert('Failed to delete user')
    }
  }

  return (
    <AuthGuard allowedRoles={["admin"]}>
      <DashboardLayout>
        <div className="space-y-8">
          {/* Header */}
          <div className="animate-fade-in">
            <h1 className="text-3xl font-bold text-balance">Admin & Officials Dashboard</h1>
            <p className="text-muted-foreground mt-2">
              Comprehensive system management and data oversight for health officials
            </p>
          </div>

          {/* System Overview */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {(() => {
              const derivedActive = reportsData.filter(r => String(r.status || '').toLowerCase() === 'active').length
              const derivedAlerts = alerts.filter(a => String(a.status || '').toLowerCase() === 'active').length
              let good = 0
              for (const r of reportsData) {
                if ((r.type === 'Health' || r.kind === 'health') && (r.cases != null)) good += 1
                else if ((r.type === 'Water' || r.kind === 'water') && (r.turbidity != null && r.turbidity !== '—')) good += 1
              }
              const totalR = reportsData.length
              const derivedIntegrity = totalR > 0 ? Math.round((good / totalR) * 100) : 100
              const cards = [
                { label: "Total Users", Icon: Users, value: (usersData?.length || systemStats?.totalUsers) },
                { label: "Active Reports", Icon: FileText, value: (reportsLoaded ? derivedActive : systemStats?.activeReports) },
                { label: "Pending Alerts", Icon: AlertTriangle, value: (alertsLoaded ? derivedAlerts : systemStats?.pendingAlerts) },
                { label: "Data Integrity", Icon: BarChart3, value: (reportsLoaded ? `${derivedIntegrity}%` : (systemStats?.dataIntegrity != null ? `${systemStats?.dataIntegrity}%` : undefined)) },
              ] as const
              return cards.map(({ label, Icon, value }, idx) => (
              <Card key={idx} className="animate-slide-up">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{label}</CardTitle>
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{value ?? '—'}</div>
                  <p className="text-xs text-muted-foreground">{value != null ? 'Live' : 'Awaiting data'}</p>
                </CardContent>
              </Card>
              ))
            })()}
          </div>

          {/* Main Dashboard Tabs */}
          <Tabs defaultValue="reports" className="space-y-6">
            <TabsList className="grid w-full grid-cols-5">
              <TabsTrigger value="reports">Reports</TabsTrigger>
              <TabsTrigger value="users">Users</TabsTrigger>
              <TabsTrigger value="alerts">Alerts</TabsTrigger>
              <TabsTrigger value="analytics">Analytics</TabsTrigger>
              <TabsTrigger value="settings">Settings</TabsTrigger>
            </TabsList>

            {/* Reports Management */}
            <TabsContent value="reports" className="space-y-6">
              {/* Filters */}
              <Card className="animate-slide-up">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Filter className="h-5 w-5" />
                    Data Filters & Export
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-4">
                    <div className="relative">
                      <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search reports..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                    <Select value={stateFilter} onValueChange={setStateFilter}>
                      <SelectTrigger>
                        <SelectValue placeholder="Filter by state" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All States</SelectItem>
                        <SelectItem value="assam">Assam</SelectItem>
                        <SelectItem value="manipur">Manipur</SelectItem>
                        <SelectItem value="mizoram">Mizoram</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={districtFilter} onValueChange={setDistrictFilter}>
                      <SelectTrigger>
                        <SelectValue placeholder="Filter by district" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Districts</SelectItem>
                        <SelectItem value="kamrup">Kamrup</SelectItem>
                        <SelectItem value="jorhat">Jorhat</SelectItem>
                        <SelectItem value="imphal-east">Imphal East</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger>
                        <SelectValue placeholder="Filter by status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="reviewed">Reviewed</SelectItem>
                        <SelectItem value="resolved">Resolved</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => handleExportData("excel")}>
                        <Download className="h-4 w-4 mr-2" />
                        Excel
                      </Button>
                      <Button variant="outline" onClick={() => handleExportData("pdf")}>
                        <Download className="h-4 w-4 mr-2" />
                        PDF
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Reports Table */}
              <Card className="animate-slide-up">
                <CardHeader>
                  <CardTitle>All Reports</CardTitle>
                  <CardDescription>Comprehensive view of all health and water quality reports</CardDescription>
                </CardHeader>
                <CardContent>
                  {reportsData.length === 0 ? (
                    <div className="p-6 text-sm text-muted-foreground text-center">No reports yet.</div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Location</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Details</TableHead>
                          <TableHead>Severity/Risk</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Date</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {reportsData
                          .filter((report) => {
                            const matchesSearch = (
                              (report.village || '').toLowerCase().includes(searchTerm.toLowerCase())
                            )
                            const matchesState = stateFilter === 'all' || (report.state || '').toLowerCase() === stateFilter
                            const matchesDistrict = districtFilter === 'all' || (report.district || '').toLowerCase() === districtFilter
                            const matchesStatus = statusFilter === 'all' || (report.status || '').toLowerCase() === statusFilter
                            return matchesSearch && matchesState && matchesDistrict && matchesStatus
                          })
                          .map((report, index) => (
                          <TableRow key={index}>
                            <TableCell>
                              <div>
                                <div className="font-medium">{report.village}</div>
                                <div className="text-sm text-muted-foreground">
                                  {report.district}, {report.state}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="flex items-center gap-1 w-fit">
                                {report.type === "Health" ? (
                                  <Activity className="h-3 w-3" />
                                ) : (
                                  <Droplets className="h-3 w-3" />
                                )}
                                {report.type}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {report.type === "Health" ? (
                                <span>{report.cases} cases</span>
                              ) : (
                                <span>{report.turbidity} NTU</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  report.severity === "high" || report.risk === "high"
                                    ? "destructive"
                                    : report.severity === "moderate" || report.risk === "moderate"
                                      ? "default"
                                      : "secondary"
                                }
                              >
                                {report.severity || report.risk}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  report.status === "pending"
                                    ? "default"
                                    : report.status === "reviewed"
                                      ? "secondary"
                                      : "outline"
                                }
                              >
                                {report.status}
                              </Badge>
                            </TableCell>
                            <TableCell>{report.date}</TableCell>
                            <TableCell>
                              <div className="flex gap-2">
                                <Button size="sm" variant="outline" onClick={() => {
                                  const lines = [
                                    `Type: ${report.type}`,
                                    `Location: ${report.village}`,
                                    report.type === 'Health' ? `Cases: ${report.cases}` : `Turbidity: ${report.turbidity}`,
                                    `Status: ${report.status}`,
                                    `Severity/Risk: ${report.severity || report.risk}`,
                                    `Date: ${report.date}`
                                  ]
                                  window.alert(lines.join('\n'))
                                }}>
                                  <Eye className="h-4 w-4" />
                                </Button>
                                <Button size="sm" variant="outline" onClick={async () => {
                                  // Simple inline edit: cycle status
                                  const current = (report.status || 'active').toLowerCase()
                                  const next = current === 'active' ? 'reviewed' : current === 'reviewed' ? 'resolved' : 'active'
                                  try {
                                    if (report.type === 'Health') {
                                      const res = await fetch('/api/reports/health', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: report.id, status: next }) })
                                      if (!res.ok) throw new Error('Failed')
                                    } else {
                                      const res = await fetch('/api/reports/water', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: report.id, status: next }) })
                                      if (!res.ok) throw new Error('Failed')
                                    }
                                    // Refresh reports and stats after edit
                                    const [healthRes, waterRes, statsRes] = await Promise.all([
                                      fetch('/api/reports/health?limit=100', { cache: 'no-store' }),
                                      fetch('/api/reports/water?limit=100', { cache: 'no-store' }),
                                      fetch('/api/admin/stats', { cache: 'no-store' })
                                    ])
                                    const healthJson = healthRes.ok ? await healthRes.json() : { reports: [] }
                                    const waterJson = waterRes.ok ? await waterRes.json() : { reports: [] }
                                    const normalizeSeverity = (s?: string) => {
                                      const x = String(s || '').toLowerCase(); if (x === 'medium') return 'moderate'; return x || 'low'
                                    }
                                    const mapRisk = (v?: string) => {
                                      const x = (v || '').toLowerCase(); if (x === 'safe') return 'low'; if (x === 'moderate') return 'moderate'; if (x === 'unsafe' || x === 'high' || x === 'critical') return 'high'; return 'moderate'
                                    }
                                    const health = (healthJson.reports || []).map((r: any) => ({
                                      kind: 'health' as const,
                                      id: r.id,
                                      village: r.village_name ?? 'Unknown', district: r.district ?? '-', state: r.state ?? '-',
                                      cases: r.cases ?? 0, turbidity: undefined, severity: normalizeSeverity(r.severity), risk: undefined,
                                      status: r.status ?? 'active', created_at: r.created_at, incident_date: r.incident_date,
                                      date: formatISTSmart(r.created_at), type: 'Health',
                                    }))
                                    const water = (waterJson.reports || []).map((r: any) => ({
                                      kind: 'water' as const,
                                      id: r.id,
                                      village: r.location ?? 'Unknown', district: '-', state: '-', cases: undefined,
                                      turbidity: r.turbidity ?? '—', severity: undefined, risk: mapRisk(r.contamination_level || r.risk_level),
                                      status: r.status ?? 'active', created_at: r.created_at, tested_at: r.tested_at,
                                      date: formatISTSmart(r.created_at), type: 'Water',
                                    }))
                                    const combined = [...health, ...water].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                                    setReportsData(combined)
                                    const statsJson = statsRes.ok ? await statsRes.json() : null
                                    if (statsJson?.stats) setSystemStats(statsJson.stats)
                                  } catch (e) {
                                    console.error('Update report status failed', e)
                                    window.alert('Failed to update report')
                                  }
                                }}>
                                  <Edit className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* User Management */}
            <TabsContent value="users" className="space-y-6">
              <Card className="animate-slide-up">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>User Management</CardTitle>
                    <CardDescription>Manage user accounts, roles, and permissions</CardDescription>
                  </div>
                  <Button onClick={handleAddUser}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add User
                  </Button>
                </CardHeader>
                <CardContent>
                  {usersData.length === 0 ? (
                    <div className="p-6 text-sm text-muted-foreground text-center">No users found.</div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Village</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Last Login</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {usersData.map((user) => (
                          <TableRow key={user.id}>
                            <TableCell className="font-medium">{[user.first_name, user.last_name].filter(Boolean).join(' ') || '—'}</TableCell>
                            <TableCell>{user.email}</TableCell>
                            <TableCell>
                              <Badge variant="outline">{user.role}</Badge>
                            </TableCell>
                            <TableCell>—</TableCell>
                            <TableCell>
                              <Badge variant={user.is_verified ? "secondary" : "outline"}>{user.is_verified ? 'verified' : 'unverified'}</Badge>
                            </TableCell>
                            <TableCell>{formatISTSmart(user.created_at)}</TableCell>
                            <TableCell>
                              <div className="flex gap-2">
                                <Button size="sm" variant="outline" onClick={() => handleEditUser(user)}>
                                  <Edit className="h-4 w-4" />
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => handleDeleteUser(user)}>
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Alert Management */}
            <TabsContent value="alerts" className="space-y-6">
              <Card className="animate-slide-up">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Alert Management</CardTitle>
                    <CardDescription>Create, manage, and broadcast health alerts</CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  {alerts.length === 0 ? (
                    <div className="p-6 text-sm text-muted-foreground text-center">No alerts.</div>
                  ) : (
                    <div className="space-y-4">
                      {alerts.map((alert) => (
                        <div key={alert.id} className="border rounded-lg p-4">
                          <div className="flex items-start justify-between">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <h4 className="font-medium">{alert.title}</h4>
                                <Badge
                                  variant={
                                    alert.severity === "high"
                                      ? "destructive"
                                      : alert.severity === "moderate"
                                        ? "default"
                                        : "secondary"
                                  }
                                >
                                  {alert.severity}
                                </Badge>
                                <Badge variant={alert.status === "active" ? "secondary" : "outline"}>
                                  {alert.status}
                                </Badge>
                              </div>
                              <p className="text-sm text-muted-foreground mb-2">{alert.message}</p>
                              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                <span>Villages: {alert.location || 'All Villages'}</span>
                                <span>Created: {formatISTSmart(alert.created_at)}</span>
                              </div>
                            </div>
                            <div className="flex gap-2">
                              <Button size="sm" variant="outline" onClick={async () => {
                                const newTitle = prompt('Update title', alert.title)
                                if (newTitle == null) return
                                try {
                                  const res = await fetch('/api/alerts', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: alert.id, title: newTitle }) })
                                  if (!res.ok) throw new Error('Failed')
                                  const refreshed = await fetch('/api/alerts?limit=100', { cache: 'no-store' })
                                  const json = refreshed.ok ? await refreshed.json() : { alerts: [] }
                                  setAlerts(json.alerts || [])
                                } catch (e) {
                                  console.error('Update alert failed', e)
                                  window.alert('Failed to update alert')
                                }
                              }}>
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button size="sm" variant="outline" onClick={async () => {
                                try {
                                  // Resend: toggle status to active to simulate broadcast
                                  const res = await fetch('/api/alerts', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: alert.id, status: 'active' }) })
                                  if (!res.ok) throw new Error('Failed')
                                  window.alert('Alert broadcasted')
                                } catch (e) {
                                  console.error('Resend alert failed', e)
                                  window.alert('Failed to broadcast alert')
                                }
                              }}>
                                <Send className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Analytics */}
            <TabsContent value="analytics" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="animate-slide-up">
                  <CardHeader>
                    <CardTitle>Monthly Report Trends</CardTitle>
                    <CardDescription>Health and water quality reports over time</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {chartData.length === 0 ? (
                      <div className="p-6 text-sm text-muted-foreground border rounded-lg text-center">No analytics to display.</div>
                    ) : (
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis />
                          <Tooltip />
                          {/* Health = red, Water = blue */}
                          <Bar dataKey="health" fill="#ef4444" name="Health Reports" />
                          <Bar dataKey="water" fill="#3b82f6" name="Water Reports" />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>

                <Card className="animate-slide-up">
                  <CardHeader>
                    <CardTitle>Resolution Rate</CardTitle>
                    <CardDescription>Monthly resolution trends</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {chartData.length === 0 ? (
                      <div className="p-6 text-sm text-muted-foreground border rounded-lg text-center">No analytics to display.</div>
                    ) : (
                      <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis />
                          <Tooltip />
                          <Line
                            type="monotone"
                            dataKey="resolved"
                            stroke="hsl(var(--chart-3))"
                            strokeWidth={3}
                            name="Resolved Cases"
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* System Settings */}
            <TabsContent value="settings" className="space-y-6">
              <Card className="animate-slide-up">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Settings className="h-5 w-5" />
                    System Configuration
                  </CardTitle>
                  <CardDescription>Manage system-wide settings and preferences</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <h4 className="font-medium">Notification Settings</h4>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="email-alerts">Email Alerts</Label>
                          <Switch id="email-alerts" defaultChecked />
                        </div>
                        <div className="flex items-center justify-between">
                          <Label htmlFor="sms-alerts">SMS Alerts</Label>
                          <Switch id="sms-alerts" defaultChecked />
                        </div>
                        <div className="flex items-center justify-between">
                          <Label htmlFor="push-notifications">Push Notifications</Label>
                          <Switch id="push-notifications" />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <h4 className="font-medium">Data Management</h4>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="auto-backup">Automatic Backup</Label>
                          <Switch id="auto-backup" defaultChecked />
                        </div>
                        <div className="flex items-center justify-between">
                          <Label htmlFor="data-retention">Extended Data Retention</Label>
                          <Switch id="data-retention" defaultChecked />
                        </div>
                        <div className="flex items-center justify-between">
                          <Label htmlFor="analytics">Advanced Analytics</Label>
                          <Switch id="analytics" />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t">
                    <Button>Save Configuration</Button>
                  </div>

                  {/* Developer utilities */}
                  <div className="pt-4 border-t">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-medium">Demo Data</h4>
                        <p className="text-sm text-muted-foreground">Insert sample users, reports, and alerts for testing</p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={async () => {
                          try {
                            const res = await fetch('/api/dev/seed', { cache: 'no-store' })
                            if (!res.ok) throw new Error('Seed failed')
                            const json = await res.json()
                            alert('Seeded demo data successfully')
                          } catch (e) {
                            console.error('Seed demo data failed', e)
                            alert('Failed to seed demo data')
                          }
                        }}
                      >
                        Load Demo Data
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </DashboardLayout>
    </AuthGuard>
  )
}
