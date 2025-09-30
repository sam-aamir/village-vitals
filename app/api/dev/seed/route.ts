import { NextRequest, NextResponse } from 'next/server'
import { sql, initializeDatabase } from '@/lib/db'

export const dynamic = 'force-dynamic'

function addDays(date: Date, days: number) {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

export async function GET(req: NextRequest) {
  try {
    await initializeDatabase()

    // Seed Users (id auto-increment). Emails are unique, so ignore if exists.
    const users = [
      { first: 'Asha', last: 'Worker', email: 'asha.worker@example.com', phone: '9000000001', role: 'health-worker' },
      { first: 'Raj', last: 'Admin', email: 'raj.admin@example.com', phone: '9000000002', role: 'admin' },
      { first: 'Meera', last: 'Community', email: 'meera.citizen@example.com', phone: '9000000003', role: 'community' },
    ]
    for (const u of users) {
      try {
        await sql`
          INSERT INTO users (first_name, last_name, email, phone, password_hash, role, is_verified)
          VALUES (${u.first}, ${u.last}, ${u.email}, ${u.phone}, 'dummy-hash', ${u.role}, TRUE)
          ON CONFLICT (email) DO NOTHING
        `
      } catch {}
    }

    // Basic villages list
    const villages = ['Kamakhya', 'Majuli', 'Kaziranga', 'Tezpur', 'Jorhat']

    // Seed Health Reports over last 5 months
    const now = new Date()
    const healthSeed = [
      { village: villages[0], cases: 12, severity: 'medium', symptoms: 'Fever, Cough', status: 'active', daysAgo: 7, state: 'assam' },
      { village: villages[1], cases: 5, severity: 'low', symptoms: 'Nausea', status: 'active', daysAgo: 18, state: 'assam' },
      { village: villages[2], cases: 20, severity: 'high', symptoms: 'Fever, Headache', status: 'under_review', daysAgo: 33, state: 'assam' },
      { village: villages[3], cases: 9, severity: 'medium', symptoms: 'Diarrhea', status: 'resolved', daysAgo: 62, state: 'assam' },
      { village: villages[4], cases: 3, severity: 'low', symptoms: 'Skin Rash', status: 'resolved', daysAgo: 85, state: 'assam' },
    ]
    for (const r of healthSeed) {
      await sql`
        INSERT INTO health_reports (village_name, cases, symptoms, severity, status, state, incident_date)
        VALUES (${r.village}, ${r.cases}, ${r.symptoms}, ${r.severity}, ${r.status}, ${r.state}, ${addDays(now, -r.daysAgo)})
      `
    }

    // Seed Water Quality Reports over last 5 months
    const waterSeed = [
      { location: villages[0], turbidity: 1.5, ph: 7.2, nitrate: 10, tds: 120, chloride: 30, contamination: 'safe', daysAgo: 6 },
      { location: villages[1], turbidity: 4.2, ph: 6.8, nitrate: 25, tds: 220, chloride: 60, contamination: 'moderate', daysAgo: 20 },
      { location: villages[2], turbidity: 9.1, ph: 7.0, nitrate: 40, tds: 350, chloride: 95, contamination: 'unsafe', daysAgo: 38 },
      { location: villages[3], turbidity: 2.3, ph: 7.4, nitrate: 12, tds: 140, chloride: 40, contamination: 'safe', daysAgo: 57 },
      { location: villages[4], turbidity: 15.5, ph: 6.5, nitrate: 50, tds: 500, chloride: 130, contamination: 'critical', daysAgo: 77 },
    ]
    for (const w of waterSeed) {
      await sql`
        INSERT INTO water_quality_reports (
          location, source_type, tested_at,
          ph_level, turbidity, coliform, bod, cod, nitrate, ammonia, tds, chloride,
          contamination_level, risk_level, risk_probability, risk_confidence,
          location_lat, location_lng, status, notes
        ) VALUES (
          ${w.location}, 'well', ${addDays(now, -w.daysAgo)},
          ${w.ph}, ${w.turbidity}, ${null}, ${null}, ${null}, ${w.nitrate}, ${null}, ${w.tds}, ${w.chloride},
          ${w.contamination}, ${w.contamination}, ${Math.floor(Math.random()*40)+60}, ${Math.floor(Math.random()*30)+60},
          ${26.18 + Math.random()}, ${91.7 + Math.random()}, 'active', 'seed data'
        )
      `
    }

    // Seed Alerts
    const alerts = [
      { title: 'Dengue Cases Rising', message: 'Increase in dengue symptoms. Use mosquito nets and remove stagnant water.', severity: 'critical', type: 'health', audience: 'all', location: villages[2], is_active: true },
      { title: 'Boil Water Advisory', message: 'Water contamination detected. Boil water before drinking.', severity: 'warning', type: 'water', audience: 'community', location: villages[4], is_active: true },
      { title: 'Vaccination Camp', message: 'Free vaccination camp this weekend.', severity: 'info', type: 'general', audience: 'all', location: villages[0], is_active: false },
    ]
    for (const a of alerts) {
      await sql`
        INSERT INTO alerts (title, message, type, severity, target_audience, location, is_active)
        VALUES (${a.title}, ${a.message}, ${a.type}, ${a.severity}, ${a.audience}, ${a.location}, ${a.is_active})
      `
    }

    return NextResponse.json({ status: 'ok', inserted: { users: users.length, health: healthSeed.length, water: waterSeed.length, alerts: alerts.length } })
  } catch (err) {
    console.error('Seed error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to seed database' }, { status: 500 })
  }
}
