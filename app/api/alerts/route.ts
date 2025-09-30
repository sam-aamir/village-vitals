import { NextRequest, NextResponse } from 'next/server'
import { sql, initializeDatabase } from '@/lib/db'

export const dynamic = 'force-dynamic'

function uiSeverityToDb(sev?: string): 'info' | 'warning' | 'critical' | 'emergency' {
  switch ((sev || '').toLowerCase()) {
    case 'low':
    case 'info':
      return 'info'
    case 'moderate':
    case 'warning':
      return 'warning'
    case 'high':
    case 'critical':
      return 'critical'
    case 'emergency':
      return 'emergency'
    default:
      return 'info'
  }
}

function dbSeverityToUi(sev?: string): 'low' | 'moderate' | 'high' {
  switch ((sev || '').toLowerCase()) {
    case 'info':
      return 'low'
    case 'warning':
      return 'moderate'
    case 'critical':
    case 'emergency':
      return 'high'
    default:
      return 'low'
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const limit = Number(searchParams.get('limit') || '100')

    const rows = await sql`
      SELECT
        id,
        user_id,
        title,
        message,
        type,
        severity,
        target_audience,
        location,
        is_active,
        to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at
      FROM alerts
      ORDER BY created_at DESC
      LIMIT ${limit}
    `

    // Normalize shape for UI convenience
    const alerts = rows.map((r: any) => ({
      id: r.id,
      title: r.title,
      message: r.message,
      type: r.type,
      severity: dbSeverityToUi(r.severity),
      audience: r.target_audience,
      location: r.location,
      status: r.is_active ? 'active' : 'resolved',
      created_at: r.created_at,
    }))

    return NextResponse.json({ status: 'ok', alerts })
  } catch (err) {
    console.error('List alerts error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to fetch alerts' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { title, message, severity, type, audience, location, status } = body || {}

    // Map UI fields
    const dbSeverity = uiSeverityToDb(severity)
    const dbType = (type || 'health') as 'health' | 'water' | 'emergency' | 'general'
    const dbAudience = (audience || 'all') as 'all' | 'health-workers' | 'community' | 'admins'
    const isActive = (String(status || 'active').toLowerCase() !== 'resolved')

    let result
    try {
      result = await sql`
        INSERT INTO alerts (title, message, type, severity, target_audience, location, is_active)
        VALUES (${title || null}, ${message || null}, ${dbType}, ${dbSeverity}, ${dbAudience}, ${location || null}, ${isActive})
        RETURNING id, title, message, type, severity, target_audience, location, is_active,
          to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at
      `
    } catch (err: any) {
      if (err && (err.code === '42703' || err.code === '42P01')) {
        console.warn('Alerts table missing, initializing DB and retrying...')
        await initializeDatabase()
        result = await sql`
          INSERT INTO alerts (title, message, type, severity, target_audience, location, is_active)
          VALUES (${title || null}, ${message || null}, ${dbType}, ${dbSeverity}, ${dbAudience}, ${location || null}, ${isActive})
          RETURNING id, title, message, type, severity, target_audience, location, is_active,
            to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at
        `
      } else {
        throw err
      }
    }

    const r = result[0]
    return NextResponse.json({
      status: 'ok',
      alert: {
        id: r.id,
        title: r.title,
        message: r.message,
        type: r.type,
        severity: dbSeverityToUi(r.severity),
        audience: r.target_audience,
        location: r.location,
        status: r.is_active ? 'active' : 'resolved',
        created_at: r.created_at,
      }
    }, { status: 201 })
  } catch (err) {
    console.error('Create alert error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to create alert' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const { id, title, message, severity, status, location } = body || {}
    const alertId = Number(id)
    if (!alertId || Number.isNaN(alertId)) {
      return NextResponse.json({ status: 'error', error: 'Missing or invalid id' }, { status: 400 })
    }
    const updates: any = {}
    if (title != null) updates.title = title
    if (message != null) updates.message = message
    if (severity != null) updates.severity = uiSeverityToDb(severity)
    if (status != null) updates.is_active = String(status).toLowerCase() !== 'resolved'
    if (location !== undefined) updates.location = location

    let res
    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ status: 'error', error: 'No fields to update' }, { status: 400 })
    }
    res = await sql`
      UPDATE alerts
      SET 
        title = COALESCE(${updates.title ?? null}, title),
        message = COALESCE(${updates.message ?? null}, message),
        severity = COALESCE(${updates.severity ?? null}, severity),
        is_active = COALESCE(${updates.is_active ?? null}, is_active),
        location = COALESCE(${updates.location ?? null}, location)
      WHERE id = ${alertId}
      RETURNING id, title, message, type, severity, target_audience, location, is_active,
        to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at
    `

    if ((res as any[]).length === 0) {
      return NextResponse.json({ status: 'error', error: 'Alert not found' }, { status: 404 })
    }
    const r = res[0]
    return NextResponse.json({
      status: 'ok',
      alert: {
        id: r.id,
        title: r.title,
        message: r.message,
        type: r.type,
        severity: dbSeverityToUi(r.severity),
        audience: r.target_audience,
        location: r.location,
        status: r.is_active ? 'active' : 'resolved',
        created_at: r.created_at,
      }
    })
  } catch (err) {
    console.error('Patch alert error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to update alert' }, { status: 500 })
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
    const res = await sql`DELETE FROM alerts WHERE id = ${id} RETURNING id`
    if ((res as any[]).length === 0) {
      return NextResponse.json({ status: 'error', error: 'Alert not found' }, { status: 404 })
    }
    return NextResponse.json({ status: 'ok', id })
  } catch (err) {
    console.error('Delete alert error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to delete alert' }, { status: 500 })
  }
}
