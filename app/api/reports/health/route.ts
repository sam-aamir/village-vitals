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
    const { village, cases, symptoms, severity, status, state, date } = body || {}

    const sev = normalizeSeverity(severity)
    const symptomsText = Array.isArray(symptoms) ? symptoms.join(', ') : (symptoms || null)
    const incident_date = date ? new Date(date) : null

    let result
    try {
      result = await sql`
        INSERT INTO health_reports (village_name, cases, symptoms, severity, status, state, incident_date)
        VALUES (${village || null}, ${cases || null}, ${symptomsText}, ${sev}, ${status || 'active'}, ${state || null}, ${incident_date})
        RETURNING *
      `
    } catch (err: any) {
      if (err && (err.code === '42703' || err.code === '42P01')) {
        console.warn('Missing columns detected. Initializing DB and retrying...')
        await initializeDatabase()
        result = await sql`
          INSERT INTO health_reports (village_name, cases, symptoms, severity, status, state, incident_date)
          VALUES (${village || null}, ${cases || null}, ${symptomsText}, ${sev}, ${status || 'active'}, ${state || null}, ${incident_date})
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
        incident_date,
        created_at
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
