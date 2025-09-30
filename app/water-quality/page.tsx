"use client"

import React, { useState, useEffect, useMemo } from "react"
import { AuthGuard } from "@/components/auth-guard"
import { DashboardLayout } from "@/components/dashboard-layout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { format } from "date-fns"
import { CalendarIcon, Droplets, AlertTriangle, CheckCircle, TrendingUp, Eye, Loader2 } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { cn, formatIST, formatISTDate, formatISTSmart } from "@/lib/utils"
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Area, AreaChart } from "recharts"

// Trends will be computed from recent submissions

// Recent tests will be fetched from backend
const recentTestsInitial: any[] = []

const getRiskColor = (risk: string) => {
  switch (risk) {
    case "low":
      return "text-green-600 bg-green-100"
    case "moderate":
      return "text-yellow-600 bg-yellow-100"
    case "high":
      return "text-red-600 bg-red-100"
    default:
      return "text-gray-600 bg-gray-100"
  }
}

// API function to call your local ML model
const predictWaterQualityRisk = async (parameters: {
  coliform: number
  turbidity: number
  bod: number
  cod: number
  nitrate: number
  ph: number
  tds: number
  chloride: number
}) => {
  try {
    const response = await fetch('/api/predict-water-risk', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(parameters),
    })
    
    if (!response.ok) {
      const errorData = await response.json()
      throw new Error(errorData.error || `HTTP error! status: ${response.status}`)
    }
    
    const result = await response.json()
    
    // Validate the response format
    if (result.status === 'error') {
      throw new Error(result.error || 'Model prediction failed')
    }
    
    return result
  } catch (error) {
    console.error('Error calling local ML model:', error)
    throw error
  }
}

export default function WaterQualityPage() {
  const [date, setDate] = useState<Date>()
  const [isDateOpen, setIsDateOpen] = useState(false)
  const [coliform, setColiform] = useState("")
  const [turbidity, setTurbidity] = useState("")
  const [bod, setBod] = useState("")
  const [cod, setCod] = useState("")
  const [nitrate, setNitrate] = useState("")
  const [tds, setTds] = useState("")
  const [ph, setPh] = useState("")
  const [chloride, setChloride] = useState("")
  const [sourceType, setSourceType] = useState("")
  const [gpsCoordinates, setGpsCoordinates] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [recentTests, setRecentTests] = useState<any[]>(recentTestsInitial)

  useEffect(() => {
    const loadRecent = async () => {
      try {
        const res = await fetch('/api/reports/water?limit=10', { cache: 'no-store' })
        if (res.ok) {
          const data = await res.json()
          setRecentTests(
            (data.reports || []).map((r: any) => ({
              id: r.id,
              location: r.location ?? 'Unknown',
              date: formatISTDate(r.created_at),
              submitted_at: formatIST(r.created_at),
              tested_at: r.tested_at ? formatISTSmart(r.tested_at) : null,
              created_at_raw: r.created_at,
              source_type: r.source_type ?? '—',
              location_lat: r.location_lat ?? null,
              location_lng: r.location_lng ?? null,
              ph_level: r.ph_level ?? null,
              turbidity: r.turbidity ?? null,
              coliform: r.coliform ?? null,
              bod: r.bod ?? null,
              cod: r.cod ?? null,
              nitrate: r.nitrate ?? null,
              tds: r.tds ?? null,
              chloride: r.chloride ?? null,
              risk: (r.risk_level
                ? r.risk_level
                : (r.contamination_level === 'safe')
                  ? 'low'
                  : (r.contamination_level === 'unsafe' || r.contamination_level === 'critical')
                    ? 'high'
                    : 'moderate') as string,
              risk_level: r.risk_level ?? null,
              risk_probability: r.risk_probability ?? null,
              risk_confidence: r.risk_confidence ?? null,
              status: r.status ?? 'active',
              notes: r.notes ?? null,
              tester: '—',
            }))
          )
        }
      } catch (e) {
        console.error('Failed to load recent water reports', e)
      }
    }
    loadRecent()
  }, [])

  // Aggregate risk counts for dashboard cards
  const riskCounts = useMemo(() => {
    const counts = { safe: 0, moderate: 0, high: 0 }
    for (const t of recentTests) {
      const rl = String(t.risk || '').toLowerCase()
      if (rl === 'low') counts.safe++
      else if (rl === 'moderate') counts.moderate++
      else if (rl === 'high') counts.high++
    }
    return counts
  }, [recentTests])

  // Compute simple monthly trends (avg turbidity, avg nitrate) from recent tests
  const trends = useMemo(() => {
    type Acc = { sumT: number; sumN: number; count: number; label: string }
    const map = new Map<string, Acc>()
    for (const t of recentTests) {
      const raw = t.created_at_raw || t.submitted_at
      const d = raw ? new Date(raw) : null
      if (!d || Number.isNaN(d.getTime())) continue
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
      const label = d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', year: 'numeric' })
      const acc = map.get(key) || { sumT: 0, sumN: 0, count: 0, label }
      acc.sumT += Number(t.turbidity ?? 0)
      acc.sumN += Number(t.nitrate ?? 0)
      acc.count += 1
      map.set(key, acc)
    }
    const rows = Array.from(map.entries())
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .slice(-6) // last 6 months if available
      .map(([, v]) => ({
        month: v.label,
        turbidity: v.count ? Number((v.sumT / v.count).toFixed(2)) : 0,
        nitrate: v.count ? Number((v.sumN / v.count).toFixed(2)) : 0,
      }))
    return rows
  }, [recentTests])
  const [currentRisk, setCurrentRisk] = useState<{
    level: string
    percentage: number
    color: string
    confidence?: number
  } | null>(null)
  const [isLoadingPrediction, setIsLoadingPrediction] = useState(false)
  const [predictionError, setPredictionError] = useState<string | null>(null)

  const hasValues = coliform && turbidity && bod && cod && nitrate && ph && tds && chloride

  // Function to get risk prediction from your model
  const getRiskPrediction = async () => {
    if (!hasValues) return

    setIsLoadingPrediction(true)
    setPredictionError(null)

    try {
      const parameters = {
        coliform: Number(coliform),
        turbidity: Number(turbidity),
        bod: Number(bod),
        cod: Number(cod),
        nitrate: Number(nitrate),
        ph: Number(ph),
        tds: Number(tds),
        chloride: Number(chloride),
      }

      const prediction = await predictWaterQualityRisk(parameters)

      let riskLevel: string
      let percentage: number
      let color: string

      if (prediction.risk_level === "high" || prediction.probability > 0.7) {
        riskLevel = "high"
        percentage = Math.round(Number(prediction.probability) * 100)
        color = "red"
      } else if (prediction.risk_level === "moderate" || prediction.probability > 0.4) {
        riskLevel = "moderate"
        percentage = Math.round(Number(prediction.probability) * 100)
        color = "yellow"
      } else {
        riskLevel = "low"
        percentage = Math.round(Number(prediction.probability) * 100)
        color = "green"
      }

      setCurrentRisk({
        level: riskLevel,
        percentage,
        color,
        confidence: prediction.confidence != null ? Math.round(Number(prediction.confidence) * 100) : undefined,
      })
    } catch (err: any) {
      console.error('Prediction error:', err)
      setPredictionError(typeof err?.message === 'string' ? err.message : 'Prediction failed; using fallback estimate')
      const fallback = getFallbackRiskLevel({
        coliform: Number(coliform),
        turbidity: Number(turbidity),
        bod: Number(bod),
        cod: Number(cod),
        nitrate: Number(nitrate),
        ph: Number(ph),
        tds: Number(tds),
        chloride: Number(chloride),
      })
      setCurrentRisk(fallback)
    } finally {
      setIsLoadingPrediction(false)
    }
  }

  // Fallback risk assessment (your original logic)
  const getFallbackRiskLevel = (values: {
    coliform: number
    turbidity: number
    bod: number
    cod: number
    nitrate: number
    ph: number
    tds: number
    chloride: number
  }) => {
    let score = 0

    if (values.coliform > 1000) score += 3
    else if (values.coliform > 100) score += 2
    else if (values.coliform > 0) score += 1

    if (values.turbidity > 10) score += 2
    if (values.bod > 5) score += 2
    if (values.cod > 10) score += 2
    if (values.nitrate > 50) score += 2
    if (values.tds > 1000) score += 2
    else if (values.tds > 500) score += 1
    if (values.chloride > 250) score += 2
    else if (values.chloride > 150) score += 1
    if (values.ph < 6.5 || values.ph > 8.5) score += 1

    if (score <= 3) return { level: "low", percentage: 30, color: "green" }
    if (score <= 6) return { level: "moderate", percentage: 65, color: "yellow" }
    return { level: "high", percentage: 90, color: "red" }
  }

  // Trigger prediction when all values are entered
  useEffect(() => {
    if (hasValues) {
      const timeoutId = setTimeout(() => {
        getRiskPrediction()
      }, 500) // Debounce for 500ms

      return () => clearTimeout(timeoutId)
    } else {
      setCurrentRisk(null)
      setPredictionError(null)
    }
  }, [coliform, turbidity, bod, cod, nitrate, ph, tds, chloride])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sourceType) {
      window.alert("Please select a water source type before submitting.")
      return
    }
    setIsSubmitting(true)

    // Here you can also send the risk prediction along with the form data
    const submissionData = {
      date: date?.toISOString(),
      location: (document.getElementById('location') as HTMLInputElement)?.value,
      sourceType,
      gpsCoordinates,
      measurements: {
        coliform: Number(coliform),
        turbidity: Number(turbidity),
        bod: Number(bod),
        cod: Number(cod),
        nitrate: Number(nitrate),
        ph: Number(ph),
        tds: Number(tds),
        chloride: Number(chloride),
      },
      riskAssessment: currentRisk ? {
        level: currentRisk.level,
        percentage: currentRisk.percentage,
        confidence: currentRisk.confidence ?? null,
      } : null,
      notes: (document.getElementById('notes') as HTMLTextAreaElement)?.value,
    }

    // Submit to your backend
    try {
      const resp = await fetch('/api/reports/water', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(submissionData),
      })
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}))
        throw new Error(err.error || 'Failed to save report')
      }
      // Refresh recent list after submission
      const res = await fetch('/api/reports/water?limit=10', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        setRecentTests(
          (data.reports || []).map((r: any) => ({
            id: r.id,
            location: r.location ?? 'Unknown',
            date: formatISTDate(r.created_at),
            submitted_at: formatIST(r.created_at),
            tested_at: r.tested_at ? formatISTSmart(r.tested_at) : null,
            source_type: r.source_type ?? '—',
            location_lat: r.location_lat ?? null,
            location_lng: r.location_lng ?? null,
            ph_level: r.ph_level ?? null,
            turbidity: r.turbidity ?? null,
            coliform: r.coliform ?? null,
            bod: r.bod ?? null,
            cod: r.cod ?? null,
            nitrate: r.nitrate ?? null,
            tds: r.tds ?? null,
            chloride: r.chloride ?? null,
            risk: (r.risk_level
              ? r.risk_level
              : (r.contamination_level === 'safe')
                ? 'low'
                : (r.contamination_level === 'unsafe' || r.contamination_level === 'critical')
                  ? 'high'
                  : 'moderate') as string,
            risk_level: r.risk_level ?? null,
            risk_probability: r.risk_probability ?? null,
            risk_confidence: r.risk_confidence ?? null,
            status: r.status ?? 'active',
            notes: r.notes ?? null,
            tester: '—',
          }))
        )
      }
      setIsSubmitting(false)
      setIsSubmitted(true)
    } catch (error) {
      console.error('Submission error:', error)
      setIsSubmitting(false)
      window.alert("Failed to submit test results. Please try again.")
    }
  }

  if (isSubmitted) {
    return (
      <AuthGuard>
        <DashboardLayout>
          <div className="max-w-2xl mx-auto">
            <Card className="text-center animate-slide-up">
              <CardContent className="pt-6">
                <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Droplets className="w-8 h-8 text-blue-600" />
                </div>
                <h2 className="text-2xl font-bold mb-2">Water Quality Test Submitted</h2>
                <p className="text-muted-foreground mb-6">
                  Your water quality test results have been recorded and analyzed by our ML model. Alerts will be sent if
                  immediate action is required.
                </p>
                <div className="flex gap-4 justify-center">
                  <Button onClick={() => setIsSubmitted(false)}>Submit Another Test</Button>
                  <Button variant="outline" asChild>
                    <a href="/dashboard">Return to Dashboard</a>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </DashboardLayout>
      </AuthGuard>
    )
  }

  return (
    <AuthGuard>
      <DashboardLayout>
        <div className="space-y-8">
          <div className="animate-fade-in">
            <h1 className="text-3xl font-bold text-balance">Water Quality Monitoring</h1>
            <p className="text-muted-foreground mt-2">
              Monitor and report water quality metrics with AI-powered risk assessment
            </p>
          </div>

          <Tabs defaultValue="submit" className="space-y-6">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger
                value="submit"
                className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary"
              >
                Submit Test
              </TabsTrigger>
              <TabsTrigger
                value="dashboard"
                className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary"
              >
                Dashboard
              </TabsTrigger>
              <TabsTrigger
                value="history"
                className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary"
              >
                Test History
              </TabsTrigger>
            </TabsList>

            {/* Submit Test */}
            <TabsContent value="submit" className="space-y-8">
              <form onSubmit={handleSubmit} className="max-w-4xl space-y-8">
                <Card className="animate-slide-up">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Droplets className="h-5 w-5" />
                      Water Source Information
                    </CardTitle>
                    <CardDescription>Provide details about the water source being tested</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="test-date">Test Date</Label>
                        <Popover open={isDateOpen} onOpenChange={setIsDateOpen}>
                          <PopoverTrigger asChild>
                            <Button
                              id="test-date"
                              type="button"
                              aria-haspopup="dialog"
                              aria-expanded={isDateOpen}
                              variant="outline"
                              className={cn(
                                "w-full justify-start text-left font-normal",
                                !date && "text-muted-foreground",
                              )}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {date ? format(date, "PPP") : "Select test date"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0">
                            <Calendar
                              mode="single"
                              selected={date}
                              onSelect={(d) => {
                                setDate(d)
                                if (d) setIsDateOpen(false)
                              }}
                              onDayClick={(d) => {
                                setDate(d)
                                if (d) setIsDateOpen(false)
                              }}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                        {/* Removed native date picker to use only the calendar popover */}
                        <input type="hidden" name="testDate" value={date ? date.toISOString() : ""} />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="location">Location/Village</Label>
                        <Input id="location" placeholder="Enter location or village name" required />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="source-type">Source Type</Label>
                        <Select value={sourceType} onValueChange={setSourceType}>
                          <SelectTrigger id="source-type" className="w-full">
                            <SelectValue placeholder="Select water source type" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="well">Well</SelectItem>
                            <SelectItem value="river">River</SelectItem>
                            <SelectItem value="tap">Tap</SelectItem>
                            <SelectItem value="borehole">Borehole</SelectItem>
                            <SelectItem value="rainwater">Rainwater</SelectItem>
                            <SelectItem value="pond">Pond</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                        <input type="hidden" name="sourceType" value={sourceType} required aria-required="true" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="gps">GPS Coordinates (Optional)</Label>
                        <Input
                          id="gps"
                          name="gps"
                          placeholder="e.g., 26.1445, 91.7362"
                          value={gpsCoordinates}
                          onChange={(e) => setGpsCoordinates(e.target.value)}
                          pattern={"^-?\\d{1,2}(\\.\\d+)?,\\s*-?\\d{1,3}(\\.\\d+)?$"}
                          title="Enter coordinates as Latitude, Longitude"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Water Quality Metrics */}
                <Card className="animate-slide-up">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <TrendingUp className="h-5 w-5" />
                      Quality Measurements
                    </CardTitle>
                    <CardDescription>Enter the measured water quality parameters for AI risk assessment</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <Label htmlFor="coliform">Coliform Bacteria (CFU/mL)</Label>
                        <Input
                          id="coliform"
                          type="number"
                          value={coliform}
                          onChange={(e) => setColiform(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="turbidity">Turbidity (NTU)</Label>
                        <Input
                          id="turbidity"
                          type="number"
                          step="0.1"
                          value={turbidity}
                          onChange={(e) => setTurbidity(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="bod">BOD (mg/L)</Label>
                        <Input
                          id="bod"
                          type="number"
                          step="0.1"
                          value={bod}
                          onChange={(e) => setBod(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="cod">COD (mg/L)</Label>
                        <Input
                          id="cod"
                          type="number"
                          step="0.1"
                          value={cod}
                          onChange={(e) => setCod(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="nitrate">Nitrate (NO₃⁻) (mg/L)</Label>
                        <Input
                          id="nitrate"
                          type="number"
                          step="0.1"
                          value={nitrate}
                          onChange={(e) => setNitrate(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="ph">pH (pH units)</Label>
                        <Input
                          id="ph"
                          type="number"
                          step="0.01"
                          value={ph}
                          onChange={(e) => setPh(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="tds">Total Dissolved Solids (TDS) (mg/L)</Label>
                        <Input
                          id="tds"
                          type="number"
                          step="1"
                          value={tds}
                          onChange={(e) => setTds(e.target.value)}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="chloride">Chloride (Cl) (mg/L)</Label>
                        <Input
                          id="chloride"
                          type="number"
                          step="1"
                          value={chloride}
                          onChange={(e) => setChloride(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    {/* Risk Indicator */}
                    {hasValues && (
                      <div className="p-4 border rounded-lg bg-muted/30">
                        <div className="flex items-center justify-between mb-3">
                          <h4 className="font-medium flex items-center gap-2">
                            AI Risk Assessment
                            {isLoadingPrediction && <Loader2 className="h-4 w-4 animate-spin" />}
                          </h4>
                          {currentRisk && (
                            <Badge className={getRiskColor(currentRisk.level)}>
                              {currentRisk.level.toUpperCase()} RISK
                            </Badge>
                          )}
                        </div>
                        
                        {predictionError && (
                          <div className="mb-3 text-sm text-yellow-600 bg-yellow-50 p-2 rounded">
                            ⚠️ {predictionError}
                          </div>
                        )}
                        
                        {currentRisk && (
                          <div className="space-y-2">
                            <div className="flex justify-between text-sm">
                              <span>Risk Level</span>
                              <span>{currentRisk.percentage}%</span>
                            </div>
                            <Progress
                              value={currentRisk.percentage}
                              className={`h-2 ${
                                currentRisk.color === "green"
                                  ? "[&>div]:bg-green-500"
                                  : currentRisk.color === "yellow"
                                    ? "[&>div]:bg-yellow-500"
                                    : "[&>div]:bg-red-500"
                              }`}
                            />
                            {currentRisk.confidence && (
                              <div className="text-xs text-muted-foreground">
                                Model Confidence: {currentRisk.confidence}%
                              </div>
                            )}
                          </div>
                        )}
                        
                        {isLoadingPrediction && !currentRisk && (
                          <div className="text-sm text-muted-foreground flex items-center gap-2">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Analyzing water quality parameters...
                          </div>
                        )}
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="notes">Additional Notes</Label>
                      <Textarea
                        id="notes"
                        placeholder="Any observations, unusual conditions, or additional information..."
                        rows={3}
                      />
                    </div>
                  </CardContent>
                </Card>

                {/* Submit Button */}
                <div className="flex justify-end gap-4">
                  <Button type="button" variant="outline" asChild>
                    <a href="/dashboard">Cancel</a>
                  </Button>
                  <Button type="submit" disabled={isSubmitting} className="min-w-32">
                    {isSubmitting ? "Submitting..." : "Submit Test Results"}
                  </Button>
                </div>
              </form>
            </TabsContent>

            {/* Dashboard */}
            <TabsContent value="dashboard" className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="animate-slide-up">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Safe Sources</CardTitle>
                    <CheckCircle className="h-4 w-4 text-green-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-green-600">{riskCounts.safe}</div>
                    <p className="text-xs text-muted-foreground">from last {recentTests.length || 0} tests</p>
                  </CardContent>
                </Card>

                <Card className="animate-slide-up">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Moderate Risk</CardTitle>
                    <AlertTriangle className="h-4 w-4 text-yellow-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-yellow-600">{riskCounts.moderate}</div>
                    <p className="text-xs text-muted-foreground">from last {recentTests.length || 0} tests</p>
                  </CardContent>
                </Card>

                <Card className="animate-slide-up">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">High Risk</CardTitle>
                    <AlertTriangle className="h-4 w-4 text-red-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-red-600">{riskCounts.high}</div>
                    <p className="text-xs text-muted-foreground">from last {recentTests.length || 0} tests</p>
                  </CardContent>
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="animate-slide-up">
                  <CardHeader>
                    <CardTitle>Turbidity Trends</CardTitle>
                    <CardDescription>Monthly average turbidity levels (NTU)</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {trends.length === 0 ? (
                      <div className="p-6 text-sm text-muted-foreground border rounded-lg text-center">No turbidity trend data.</div>
                    ) : (
                      <ResponsiveContainer width="100%" height={300}>
                        <AreaChart data={trends}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis />
                          <Tooltip />
                          <Area
                            type="monotone"
                            dataKey="turbidity"
                            stroke="hsl(var(--chart-1))"
                            fill="hsl(var(--chart-1))"
                            fillOpacity={0.3}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>

                <Card className="animate-slide-up">
                  <CardHeader>
                    <CardTitle>Nitrate Trends</CardTitle>
                    <CardDescription>Monthly average nitrate levels (mg/L)</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {trends.length === 0 ? (
                      <div className="p-6 text-sm text-muted-foreground border rounded-lg text-center">No nitrate trend data.</div>
                    ) : (
                      <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={trends}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="month" />
                          <YAxis />
                          <Tooltip />
                          <Line type="monotone" dataKey="nitrate" stroke="hsl(var(--chart-2))" strokeWidth={3} />
                        </LineChart>
                      </ResponsiveContainer>
                    )}
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            {/* History */}
            <TabsContent value="history" className="space-y-6">
              <Card className="animate-slide-up">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Recent Water Quality Tests</CardTitle>
                    <CardDescription>Latest test results from all sources</CardDescription>
                  </div>
                  <Button asChild>
                    <a href="/reports">
                      <Eye className="h-4 w-4 mr-2" />
                      View All Reports
                    </a>
                  </Button>
                </CardHeader>
                <CardContent>
                  {recentTests.length === 0 ? (
                    <div className="p-6 text-sm text-muted-foreground border rounded-lg">
                      No recent water quality tests yet.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {recentTests.map((test) => (
                        <Dialog key={test.id}>
                          <DialogTrigger asChild>
                            <div
                              className="flex items-center justify-between p-4 border rounded-lg cursor-pointer hover:bg-muted/50 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              role="button"
                              tabIndex={0}
                              aria-label={`Open details for ${test.location}`}
                            >
                              <div className="flex items-center gap-4">
                                <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${getRiskColor(test.risk)}`}>
                                  <Droplets className="h-6 w-6" />
                                </div>
                                <div>
                                  <h4 className="font-medium">{test.location}</h4>
                                  <p className="text-sm text-muted-foreground">
                                    Tested by {test.tester} on {test.date}
                                  </p>
                                  <div className="flex flex-wrap gap-4 mt-1 text-xs text-muted-foreground">
                                    <span>pH: {test.ph_level ?? '—'}</span>
                                    <span>Turbidity: {test.turbidity ?? '—'} NTU</span>
                                    <span>TDS: {test.tds ?? '—'} mg/L</span>
                                    <span>Chloride: {test.chloride ?? '—'} mg/L</span>
                                    <span>Nitrate: {test.nitrate ?? '—'} mg/L</span>
                                  </div>
                                </div>
                              </div>
                              <Badge className={getRiskColor(test.risk)}>{String(test.risk).toUpperCase()} RISK</Badge>
                            </div>
                          </DialogTrigger>
                          <DialogContent className="sm:max-w-xl">
                            <DialogHeader>
                              <DialogTitle>Water Test Details</DialogTitle>
                              <DialogDescription>
                                {test.location} • {test.submitted_at}
                              </DialogDescription>
                            </DialogHeader>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                              <div><span className="text-muted-foreground">Source:</span> {test.source_type}</div>
                              <div><span className="text-muted-foreground">Status:</span> {test.status}</div>
                              <div className="sm:col-span-2"><span className="text-muted-foreground">Risk:</span> <Badge className={getRiskColor(test.risk)}>{String(test.risk).toUpperCase()}</Badge>{test.risk_level ? <span className="ml-2">({test.risk_level}{test.risk_probability != null ? ` • ${Math.round(Number(test.risk_probability))}%` : ''}{test.risk_confidence != null ? ` • conf. ${Math.round(Number(test.risk_confidence))}%` : ''})</span> : null}</div>
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-3 text-sm">
                              <div>pH: <strong>{test.ph_level ?? '—'}</strong></div>
                              <div>Turbidity: <strong>{test.turbidity ?? '—'} NTU</strong></div>
                              <div>TDS: <strong>{test.tds ?? '—'} mg/L</strong></div>
                              <div>BOD: <strong>{test.bod ?? '—'}</strong></div>
                              <div>COD: <strong>{test.cod ?? '—'}</strong></div>
                              <div>Coliform: <strong>{test.coliform ?? '—'} CFU/mL</strong></div>
                              <div>Chloride: <strong>{test.chloride ?? '—'} mg/L</strong></div>
                              <div>Nitrate: <strong>{test.nitrate ?? '—'} mg/L</strong></div>
                            </div>
                            {(test.location_lat != null && test.location_lng != null) && (
                              <div className="mt-2 text-sm">
                                <span className="text-muted-foreground">Coordinates:</span> {test.location_lat}, {test.location_lng}
                              </div>
                            )}
                            {test.notes && (
                              <div className="mt-3 text-sm">
                                <div className="text-muted-foreground mb-1">Notes</div>
                                <div className="whitespace-pre-wrap">{test.notes}</div>
                              </div>
                            )}
                          </DialogContent>
                        </Dialog>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </DashboardLayout>
    </AuthGuard>
  )
}