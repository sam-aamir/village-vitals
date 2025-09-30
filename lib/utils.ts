import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Internal: robustly parse input as a Date.
// If a string has a time portion but no timezone (common with Postgres TIMESTAMP without time zone),
// assume it is UTC, then convert to IST for display. This avoids the 5.5h drift when the browser
// interprets such strings as local time.
function parseDateInput(input: string | number | Date): Date {
  if (input instanceof Date) return input
  if (typeof input === 'number') return new Date(input)
  const raw = String(input).trim()
  // Normalize common variants before detection
  // 1) Replace trailing ' UTC' with 'Z'
  // 2) Ensure date-time separator is 'T' (JS Date prefers ISO format)
  let s = raw.replace(/\sUTC$/i, 'Z').replace(' ', 'T')
  // Detect if the string has a time portion
  const hasTime = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)
  // Detect explicit timezone markers at the end: Z, +HH, +HHMM, +HH:MM
  const hasTZ = /(?:[zZ]|[+-]\d{2}(?::?\d{2})?)$/.test(s)
  // If there's time but no timezone, assume UTC (server often stores UTC without TZ)
  if (hasTime && !hasTZ) s = s + 'Z'
  return new Date(s)
}

// Format a date/time in Indian Standard Time (IST)
export function formatIST(
  input: string | number | Date,
  options: Intl.DateTimeFormatOptions = {
    year: 'numeric', month: 'short', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  },
  offsetMinutes: number = 0
) {
  try {
    const d0 = parseDateInput(input)
    const d = offsetMinutes ? new Date(d0.getTime() + offsetMinutes * 60_000) : d0
    return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', ...options })
  } catch {
    return String(input)
  }
}

// Format a date only (no time) in IST
export function formatISTDate(
  input: string | number | Date,
  options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: '2-digit' },
  offsetMinutes: number = 0
) {
  // For date-only, avoid forcing UTC if no time part; but if time exists w/o TZ, treat as UTC.
  try {
    const s = typeof input === 'string' ? input : undefined
    const d0 = s ? parseDateInput(s) : parseDateInput(input)
    const d = offsetMinutes ? new Date(d0.getTime() + offsetMinutes * 60_000) : d0
    return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', ...options })
  } catch {
    return String(input)
  }
}

// Format IST date-time, but if time is exactly midnight in IST, show only the date.
export function formatISTSmart(input: string | number | Date, offsetMinutes: number = 0) {
  try {
    const d0 = parseDateInput(input)
    const d = offsetMinutes ? new Date(d0.getTime() + offsetMinutes * 60_000) : d0
    const time = d.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false })
    if (time === '00:00:00') {
      return formatISTDate(d, undefined, offsetMinutes)
    }
    return formatIST(d, undefined, offsetMinutes)
  } catch {
    return String(input)
  }
}
