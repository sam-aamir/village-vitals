"use client"

import { useEffect, useState } from "react"
import { AuthGuard } from "@/components/auth-guard"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AlertTriangle, Search, Filter, Plus, Eye, Edit, Trash2 } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { formatISTSmart } from "@/lib/utils"

type AlertItem = {
  id: number
  title: string
  message: string
  severity: 'low' | 'moderate' | 'high'
  status: 'active' | 'resolved'
  created_at: string
  location?: string | null
}

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [severityFilter, setSeverityFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [newAlert, setNewAlert] = useState<{ title: string; message: string; severity?: string; villages?: string }>({ title: '', message: '' })

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/alerts?limit=100', { cache: 'no-store' })
        const json = res.ok ? await res.json() : { alerts: [] }
        setAlerts(json.alerts || [])
      } catch (e) {
        console.error('Failed to load alerts', e)
      }
    }
    load()
  }, [])

  const refreshAlerts = async () => {
    try {
      const res = await fetch('/api/alerts?limit=100', { cache: 'no-store' })
      const json = res.ok ? await res.json() : { alerts: [] }
      setAlerts(json.alerts || [])
    } catch (e) {
      console.error('Refresh alerts failed', e)
    }
  }

  const filteredAlerts = alerts.filter((alert) => {
    const q = searchTerm.toLowerCase()
    const matchesSearch = alert.title.toLowerCase().includes(q) || alert.message.toLowerCase().includes(q)
    const matchesSeverity = severityFilter === 'all' || alert.severity === severityFilter
    const matchesStatus = statusFilter === 'all' || alert.status === statusFilter
    return matchesSearch && matchesSeverity && matchesStatus
  })

  return (
    <AuthGuard>
      <DashboardLayout>
        <div className="space-y-8">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="animate-fade-in">
              <h1 className="text-3xl font-bold">Alert Management</h1>
              <p className="text-muted-foreground mt-2">Monitor and manage health alerts across all villages</p>
            </div>
            <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
              <DialogTrigger asChild>
                <Button>
                  <Plus className="h-4 w-4 mr-2" />
                  Create Alert
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Create New Alert</DialogTitle>
                  <DialogDescription>Broadcast an alert to selected villages and health workers</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="alert-title">Alert Title</Label>
                    <Input id="alert-title" placeholder="Enter alert title" onChange={(e) => setNewAlert({ ...newAlert, title: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="alert-message">Message</Label>
                    <Textarea id="alert-message" placeholder="Enter alert message" rows={4} onChange={(e) => setNewAlert({ ...newAlert, message: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="alert-severity">Severity</Label>
                      <Select onValueChange={(v) => setNewAlert({ ...newAlert, severity: v })}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select severity" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="low">Low</SelectItem>
                          <SelectItem value="moderate">Moderate</SelectItem>
                          <SelectItem value="high">High</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="alert-villages">Target Villages</Label>
                      <Input
                        id="alert-villages"
                        placeholder="Enter village name(s), comma separated"
                        onChange={(e) => setNewAlert({ ...newAlert, villages: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
                    <Button onClick={async () => {
                      const title = (document.getElementById('alert-title') as HTMLInputElement)?.value
                      const message = (document.getElementById('alert-message') as HTMLTextAreaElement)?.value
                      const severity = newAlert?.severity || 'low'
                      const location = (newAlert?.villages || '').trim()
                      if (!location) { window.alert('Please enter target village(s).'); return }
                      try {
                        const resp = await fetch('/api/alerts', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ title, message, severity, type: 'health', audience: 'all', location, status: 'active' })
                        })
                        if (!resp.ok) throw new Error('Failed')
                        await refreshAlerts()
                        setIsCreateOpen(false)
                        window.alert('Alert created')
                      } catch (e) {
                        console.error('Create alert failed', e)
                        window.alert('Failed to create alert')
                      }
                    }}>
                      Create
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>

          {/* Filters */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg font-semibold flex items-center gap-2">
                <Filter className="h-4 w-4" />
                Filters
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="flex items-center gap-2 border rounded-md px-3">
                  <Search className="h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search alerts..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="border-0 focus-visible:ring-0 shadow-none px-0"
                  />
                </div>
                <Select value={severityFilter} onValueChange={setSeverityFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Filter by severity" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Severities</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="moderate">Moderate</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Alerts List */}
          {filteredAlerts.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground border rounded-lg text-center">No alerts to show.</div>
          ) : (
            <div className="space-y-4">
              {filteredAlerts.map((alert) => (
                <Card key={alert.id} className="animate-slide-up hover:shadow-md transition-shadow">
                  <CardContent className="p-6">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-start justify-between mb-3">
                          <div>
                            <h3 className="font-semibold text-lg flex items-center gap-2">
                              <AlertTriangle
                                className={`h-5 w-5 ${
                                  alert.severity === 'high' ? 'text-red-500' : alert.severity === 'moderate' ? 'text-yellow-500' : 'text-green-500'
                                }`}
                              />
                              {alert.title}
                            </h3>
                            <p className="text-sm text-muted-foreground mt-1">
                              Created on {formatISTSmart(alert.created_at)}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Badge variant={alert.severity === 'high' ? 'destructive' : alert.severity === 'moderate' ? 'default' : 'secondary'}>
                              {alert.severity}
                            </Badge>
                            <Badge variant={alert.status === 'active' ? 'default' : 'outline'}>{alert.status}</Badge>
                          </div>
                        </div>

                        <p className="text-muted-foreground mb-3">{alert.message}</p>

                        <div className="flex items-center gap-4">
                          <div>
                            <span className="text-sm font-medium">Affected Villages:</span>
                            <div className="flex flex-wrap gap-1 mt-1">
                              <Badge variant="outline" className="text-xs">{alert.location || 'All Villages'}</Badge>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => {
                          const lines = [
                            `Title: ${alert.title}`,
                            `Severity: ${alert.severity}`,
                            `Status: ${alert.status}`,
                            `Location: ${alert.location || 'All Villages'}`,
                            `Created: ${formatISTSmart(alert.created_at)}`,
                            '',
                            alert.message
                          ]
                          window.alert(lines.join('\n'))
                        }}>
                          <Eye className="h-4 w-4 mr-2" />
                          View
                        </Button>
                        <Button variant="outline" size="sm" onClick={async () => {
                          const newTitle = window.prompt('Update title', alert.title)
                          if (newTitle == null) return
                          try {
                            const res = await fetch('/api/alerts', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: alert.id, title: newTitle }) })
                            if (!res.ok) throw new Error('Failed')
                            await refreshAlerts()
                            window.alert('Alert updated')
                          } catch (e) {
                            console.error('Update alert failed', e)
                            window.alert('Failed to update alert')
                          }
                        }}>
                          <Edit className="h-4 w-4 mr-2" />
                          Edit
                        </Button>
                        <Button variant="outline" size="sm" onClick={async () => {
                          if (!window.confirm('Delete this alert?')) return
                          try {
                            const res = await fetch(`/api/alerts?id=${alert.id}`, { method: 'DELETE' })
                            if (!res.ok) throw new Error('Failed')
                            await refreshAlerts()
                            window.alert('Alert deleted')
                          } catch (e) {
                            console.error('Delete alert failed', e)
                            window.alert('Failed to delete alert')
                          }
                        }}>
                          <Trash2 className="h-4 w-4 mr-2" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </DashboardLayout>
    </AuthGuard>
  )
}
