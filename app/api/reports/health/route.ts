import { NextRequest, NextResponse } from 'next/server'
import { sql, initializeDatabase } from '@/lib/db'

export const dynamic = 'force-dynamic'

function normalizeSeverity(sev?: string): 'low' | 'medium' | 'high' | 'critical' {
  switch ((sev || '').toLowerCase()) {
    case 'low':
      return 'low'
    case 'medium':
    case 'moderate':
      return 'medium'
    case 'high':
      return 'high'
    case 'critical':
      return 'critical'
    default:
      return 'low'
  }
}

export async function POST(req: NextRequest) {
  try {
  const body = await req.json()
  const { village, cases, symptoms, severity, status, state, date, gpsCoordinates, lat, lng, description, contact, submitterId, submitterName } = body || {}

    const sev = normalizeSeverity(severity)
    const symptomsText = Array.isArray(symptoms) ? symptoms.join(', ') : (symptoms || null)
    const incident_date = date ? new Date(date) : null
    const descriptionText = typeof description === 'string' && description.trim().length > 0 ? description.trim() : null
    const contactInfo = typeof contact === 'string' && contact.trim().length > 0 ? contact.trim() : null
    const submitterNameText = typeof submitterName === 'string' && submitterName.trim().length > 0 ? submitterName.trim() : null
    const submitterIdentifier = typeof submitterId === 'string' && submitterId.trim().length > 0 ? submitterId.trim() : null
    if (!submitterIdentifier || !submitterNameText) {
      return NextResponse.json({ status: 'error', error: 'submitterId and submitterName are required' }, { status: 400 })
    }

    // Parse coordinates from either a string "lat,lng" or numeric fields
    let location_lat: number | null = null
    let location_lng: number | null = null
    if (typeof gpsCoordinates === 'string') {
      const parts = gpsCoordinates.split(',').map((s: string) => s.trim())
      if (parts.length === 2) {
        const la = Number(parts[0])
        const ln = Number(parts[1])
        if (!Number.isNaN(la) && !Number.isNaN(ln)) {
          location_lat = la
          location_lng = ln
        }
      }
    } else {
      const la = Number(lat)
      const ln = Number(lng)
      if (!Number.isNaN(la) && !Number.isNaN(ln)) {
        location_lat = la
        location_lng = ln
      }
    }

    let result
    try {
      result = await sql`
  INSERT INTO health_reports (village_name, cases, symptoms, severity, status, state, incident_date, location_lat, location_lng, description, contact_info, submitter_name, submitter_identifier)
  VALUES (${village || null}, ${cases || null}, ${symptomsText}, ${sev}, ${status || 'active'}, ${state || null}, ${incident_date}, ${location_lat}, ${location_lng}, ${descriptionText}, ${contactInfo}, ${submitterNameText}, ${submitterIdentifier})
        RETURNING *
      `
    } catch (err: any) {
      if (err && (err.code === '42703' || err.code === '42P01')) {
        console.warn('Missing columns detected. Initializing DB and retrying...')
        await initializeDatabase()
        result = await sql`
          INSERT INTO health_reports (village_name, cases, symptoms, severity, status, state, incident_date, location_lat, location_lng, description, contact_info, submitter_name, submitter_identifier)
          VALUES (${village || null}, ${cases || null}, ${symptomsText}, ${sev}, ${status || 'active'}, ${state || null}, ${incident_date}, ${location_lat}, ${location_lng}, ${descriptionText}, ${contactInfo}, ${submitterNameText}, ${submitterIdentifier})
          RETURNING *
        `
      } else {
        throw err
      }
    }

    return NextResponse.json({ status: 'ok', report: result[0] }, { status: 201 })
  } catch (err) {
    console.error('Create health report error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to create health report' }, { status: 500 })
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const limit = Number(searchParams.get('limit') || '10')

    const rows = await sql`
      SELECT 
        id,
        village_name,
        cases,
        symptoms,
        severity,
        status,
        state,
        location_lat,
        location_lng,
        description,
        contact_info,
  submitter_name,
  submitter_identifier,
        to_char(incident_date AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS incident_date,
        to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at
      FROM health_reports
      ORDER BY created_at DESC
      LIMIT ${limit}
    `

    return NextResponse.json({ status: 'ok', reports: rows })
  } catch (err) {
    console.error('List health reports error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to fetch health reports' }, { status: 500 })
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

    const res = await sql`DELETE FROM health_reports WHERE id = ${id} RETURNING id`
    if ((res as any[]).length === 0) {
      return NextResponse.json({ status: 'error', error: 'Report not found' }, { status: 404 })
    }
    return NextResponse.json({ status: 'ok', id })
  } catch (err) {
    console.error('Delete health report error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to delete health report' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const { id, status, severity } = body || {}
    const reportId = Number(id)
    if (!reportId || Number.isNaN(reportId)) {
      return NextResponse.json({ status: 'error', error: 'Missing or invalid id' }, { status: 400 })
    }

    const updates: string[] = []
    if (status != null) updates.push(`status = ${sql`${status}`}` as any)
    if (severity != null) updates.push(`severity = ${sql`${normalizeSeverity(severity)}`}` as any)
    if (updates.length === 0) {
      return NextResponse.json({ status: 'error', error: 'No fields to update' }, { status: 400 })
    }

    // Build dynamic SQL safely
    let res
    if (status != null && severity != null) {
      res = await sql`UPDATE health_reports SET status = ${status}, severity = ${normalizeSeverity(severity)} WHERE id = ${reportId} RETURNING *`
    } else if (status != null) {
      res = await sql`UPDATE health_reports SET status = ${status} WHERE id = ${reportId} RETURNING *`
    } else {
      res = await sql`UPDATE health_reports SET severity = ${normalizeSeverity(severity)} WHERE id = ${reportId} RETURNING *`
    }
    if ((res as any[]).length === 0) {
      return NextResponse.json({ status: 'error', error: 'Report not found' }, { status: 404 })
    }
    return NextResponse.json({ status: 'ok', report: res[0] })
  } catch (err) {
    console.error('Patch health report error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to update health report' }, { status: 500 })
  }
}
