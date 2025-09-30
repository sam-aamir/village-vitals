import { NextRequest, NextResponse } from 'next/server'
import { sql, initializeDatabase } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const limit = Number(searchParams.get('limit') || '100')

    await initializeDatabase()

    const rows = await sql`
      SELECT id, first_name, last_name, email, phone, role, is_verified, created_at
      FROM users
      ORDER BY created_at DESC
      LIMIT ${limit}
    `

    return NextResponse.json({ status: 'ok', users: rows })
  } catch (err) {
    console.error('List users error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to fetch users' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const { first_name, last_name, email, phone, role } = body || {}
    if (!email || !role) {
      return NextResponse.json({ status: 'error', error: 'email and role are required' }, { status: 400 })
    }
    await initializeDatabase()
    const res = await sql`
      INSERT INTO users (first_name, last_name, email, phone, password_hash, role, is_verified)
      VALUES (${first_name || null}, ${last_name || null}, ${email}, ${phone || null}, 'dummy-hash', ${role}, FALSE)
      ON CONFLICT (email) DO NOTHING
      RETURNING id, first_name, last_name, email, phone, role, is_verified, created_at
    `
    if ((res as any[]).length === 0) {
      return NextResponse.json({ status: 'error', error: 'User already exists' }, { status: 409 })
    }
    return NextResponse.json({ status: 'ok', user: res[0] }, { status: 201 })
  } catch (err) {
    console.error('Create user error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to create user' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const { id, first_name, last_name, phone, role, is_verified } = body || {}
    const userId = Number(id)
    if (!userId || Number.isNaN(userId)) {
      return NextResponse.json({ status: 'error', error: 'Missing or invalid id' }, { status: 400 })
    }
    await initializeDatabase()
    const res = await sql`
      UPDATE users
      SET 
        first_name = COALESCE(${first_name ?? null}, first_name),
        last_name = COALESCE(${last_name ?? null}, last_name),
        phone = COALESCE(${phone ?? null}, phone),
        role = COALESCE(${role ?? null}, role),
        is_verified = COALESCE(${is_verified ?? null}, is_verified)
      WHERE id = ${userId}
      RETURNING id, first_name, last_name, email, phone, role, is_verified, created_at
    `
    if ((res as any[]).length === 0) {
      return NextResponse.json({ status: 'error', error: 'User not found' }, { status: 404 })
    }
    return NextResponse.json({ status: 'ok', user: res[0] })
  } catch (err) {
    console.error('Update user error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to update user' }, { status: 500 })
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
    const res = await sql`DELETE FROM users WHERE id = ${id} RETURNING id`
    if ((res as any[]).length === 0) {
      return NextResponse.json({ status: 'error', error: 'User not found' }, { status: 404 })
    }
    return NextResponse.json({ status: 'ok', id })
  } catch (err) {
    console.error('Delete user error:', err)
    return NextResponse.json({ status: 'error', error: 'Failed to delete user' }, { status: 500 })
  }
}
