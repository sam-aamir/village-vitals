import { NextRequest, NextResponse } from 'next/server'
import { sql, initializeDatabase } from '@/lib/db'
import { z } from 'zod'

export const dynamic = 'force-dynamic'

function mapRiskToContaminationLevel(risk?: string): 'safe' | 'moderate' | 'unsafe' | 'critical' {
  switch ((risk || '').toLowerCase()) {
    case 'low':
    case 'safe':
      return 'safe'
    case 'moderate':
      return 'moderate'
    case 'high':
    case 'unsafe':
      return 'unsafe'
    case 'critical':
      return 'critical'
    default:
      return 'moderate'
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      date,
      location,
      sourceType,
      gpsCoordinates,
      measurements,
      riskAssessment,
      notes,
    } = body || {}

    const tested_at = date ? new Date(date) : null
    const turbidity = measurements?.turbidity != null ? Number(measurements.turbidity) : null
    const ph_level = measurements?.ph != null ? Number(measurements.ph) : null
    const coliform = measurements?.coliform != null ? Number(measurements.coliform) : null
    const bod = measurements?.bod != null ? Number(measurements.bod) : null
    const cod = measurements?.cod != null ? Number(measurements.cod) : null
    const nitrate = measurements?.nitrate != null ? Number(measurements.nitrate) : null
  const ammonia = measurements?.ammonia != null ? Number(measurements.ammonia) : null
  const tds = measurements?.tds != null ? Number(measurements.tds) : null
  const chloride = measurements?.chloride != null ? Number(measurements.chloride) : null
    const contamination_level = mapRiskToContaminationLevel(riskAssessment?.level)
    const risk_level = riskAssessment?.level ?? null
    const risk_probability = riskAssessment?.percentage != null ? Number(riskAssessment.percentage) : null
    const risk_confidence = riskAssessment?.confidence != null ? Number(riskAssessment.confidence) : null

    let location_lat: number | null = null
    let location_lng: number | null = null
    if (gpsCoordinates && typeof gpsCoordinates === 'string') {
      const parts = gpsCoordinates.split(',').map((s: string) => s.trim())
      if (parts.length === 2) {
        const lat = Number(parts[0])
        const lng = Number(parts[1])
        if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
          location_lat = lat
          location_lng = lng
        }
      }
    }

    let result
    try {
      result = await sql`
        INSERT INTO water_quality_reports (
          location, source_type, tested_at,
          ph_level, turbidity, coliform, bod, cod, nitrate, ammonia, tds, chloride,
          contamination_level, risk_level, risk_probability, risk_confidence,
          location_lat, location_lng, status, notes
        )
        VALUES (
          ${location || null}, ${sourceType || null}, ${tested_at},
          ${ph_level}, ${turbidity}, ${coliform}, ${bod}, ${cod}, ${nitrate}, ${ammonia}, ${tds}, ${chloride},
          ${contamination_level}, ${risk_level}, ${risk_probability}, ${risk_confidence},
          ${location_lat}, ${location_lng}, 'active', ${notes || null}
        )
        RETURNING *
      `
    } catch (err: any) {
      // If columns are missing (e.g., after schema update), run initializer then retry once
      if (err && (err.code === '42703' || err.code === '42P01')) {
        console.warn('Missing columns detected. Initializing DB and retrying...')
        await initializeDatabase()
        result = await sql`
          INSERT INTO water_quality_reports (
            location, source_type, tested_at,
            ph_level, turbidity, coliform, bod, cod, nitrate, ammonia, tds, chloride,
            contamination_level, risk_level, risk_probability, risk_confidence,
            location_lat, location_lng, status, notes
          )
          VALUES (
            ${location || null}, ${sourceType || null}, ${tested_at},
            ${ph_level}, ${turbidity}, ${coliform}, ${bod}, ${cod}, ${nitrate}, ${ammonia}, ${tds}, ${chloride},
            ${contamination_level}, ${risk_level}, ${risk_probability}, ${risk_confidence},
            ${location_lat}, ${location_lng}, 'active', ${notes || null}
          )
          RETURNING *
        `
      } else {
        throw err
      }
    }

    return NextResponse.json({
      status: 'ok',
      report: result[0],
    }, { status: 201 })
  } catch (err) {
    console.error('Create water report error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to create water report' }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const limit = Number(searchParams.get('limit') || '10')

    const rows = await sql`
      SELECT 
        id,
        location,
        source_type,
        to_char(tested_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS tested_at,
        location_lat,
        location_lng,
        ph_level,
        turbidity,
        coliform,
        bod,
        cod,
        nitrate,
        ammonia,
        tds,
        chloride,
        contamination_level,
        risk_level,
        risk_probability,
        risk_confidence,
        status,
        notes,
        to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at
      FROM water_quality_reports
      ORDER BY created_at DESC
      LIMIT ${limit}
    `

    return NextResponse.json({ status: 'ok', reports: rows })
  } catch (err) {
    console.error('List water reports error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to fetch water reports' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const idParam = searchParams.get('id')
    const id = idParam ? Number(idParam) : NaN
    if (!id || Number.isNaN(id)) {
      return NextResponse.json({ status: 'error', error: 'Missing or invalid id' }, { status: 400 })
    }

    const res = await sql`DELETE FROM water_quality_reports WHERE id = ${id} RETURNING id`
    if ((res as any[]).length === 0) {
      return NextResponse.json({ status: 'error', error: 'Report not found' }, { status: 404 })
    }
    return NextResponse.json({ status: 'ok', id })
  } catch (err) {
    console.error('Delete water report error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to delete water report' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const { id, status, risk_level } = body || {}
    const reportId = Number(id)
    if (!reportId || Number.isNaN(reportId)) {
      return NextResponse.json({ status: 'error', error: 'Missing or invalid id' }, { status: 400 })
    }

    let res
    if (status != null && risk_level != null) {
      res = await sql`UPDATE water_quality_reports SET status = ${status}, risk_level = ${risk_level} WHERE id = ${reportId} RETURNING *`
    } else if (status != null) {
      res = await sql`UPDATE water_quality_reports SET status = ${status} WHERE id = ${reportId} RETURNING *`
    } else if (risk_level != null) {
      res = await sql`UPDATE water_quality_reports SET risk_level = ${risk_level} WHERE id = ${reportId} RETURNING *`
    } else {
      return NextResponse.json({ status: 'error', error: 'No fields to update' }, { status: 400 })
    }

    if ((res as any[]).length === 0) {
      return NextResponse.json({ status: 'error', error: 'Report not found' }, { status: 404 })
    }
    return NextResponse.json({ status: 'ok', report: res[0] })
  } catch (err) {
    console.error('Patch water report error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to update water report' }, { status: 500 })
  }
}
