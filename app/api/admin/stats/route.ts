import { NextRequest, NextResponse } from 'next/server'
import { sql, initializeDatabase } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    // Ensure tables exist
    await initializeDatabase()

    const [usersRes, hrActiveRes, wrActiveRes, alertsActiveRes, hrTotalRes, wrTotalRes, hrGoodRes, wrGoodRes] = await Promise.all([
      sql`SELECT COUNT(*)::int AS c FROM users`,
      sql`SELECT COUNT(*)::int AS c FROM health_reports WHERE LOWER(status) <> 'resolved'`,
      sql`SELECT COUNT(*)::int AS c FROM water_quality_reports WHERE LOWER(status) <> 'resolved'`,
      sql`SELECT COUNT(*)::int AS c FROM alerts WHERE is_active = true`,
      sql`SELECT COUNT(*)::int AS c FROM health_reports`,
      sql`SELECT COUNT(*)::int AS c FROM water_quality_reports`,
      sql`SELECT COUNT(*)::int AS c FROM health_reports WHERE symptoms IS NOT NULL`,
      sql`SELECT COUNT(*)::int AS c FROM water_quality_reports WHERE turbidity IS NOT NULL AND contamination_level IS NOT NULL`,
    ])

    const totalUsers = usersRes[0]?.c ?? 0
    const activeReports = (hrActiveRes[0]?.c ?? 0) + (wrActiveRes[0]?.c ?? 0)
    const pendingAlerts = alertsActiveRes[0]?.c ?? 0

    const totalForIntegrity = (hrTotalRes[0]?.c ?? 0) + (wrTotalRes[0]?.c ?? 0)
    const goodForIntegrity = (hrGoodRes[0]?.c ?? 0) + (wrGoodRes[0]?.c ?? 0)
    const dataIntegrity = totalForIntegrity > 0 ? Math.round((goodForIntegrity / totalForIntegrity) * 100) : 100

    return NextResponse.json({
      status: 'ok',
      stats: { totalUsers, activeReports, pendingAlerts, dataIntegrity }
    })
  } catch (err) {
    console.error('Admin stats error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to fetch admin stats' }, { status: 500 })
  }
}
