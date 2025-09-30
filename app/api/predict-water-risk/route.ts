// app/api/predict-water-risk/route.ts

import { NextRequest, NextResponse } from 'next/server'
import { spawn } from 'child_process'
import path from 'path'

export async function POST(request: NextRequest) {
  try {
  const data = await request.json()
  const { coliform, turbidity, bod, cod, nitrate, ph, tds, chloride } = data

    // Validate input data
    if (
      coliform == null || turbidity == null || bod == null || cod == null || nitrate == null ||
      ph == null || tds == null || chloride == null
    ) {
      return NextResponse.json(
        { error: 'Missing required parameters', status: 'error' },
        { status: 400 }
      )
    }

    // Path to your Python script (create this in the project root)
    const scriptPath = path.join(process.cwd(), 'scripts', 'predict_water_quality.py')
    
    const prediction = await runPythonScript(scriptPath, [
      coliform.toString(),
      turbidity.toString(),
      bod.toString(),
      cod.toString(),
      nitrate.toString(),
      ph.toString(),
      tds.toString(),
      chloride.toString(),
    ])

    return NextResponse.json(prediction)

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error', status: 'error' },
      { status: 500 }
    )
  }
}

function runPythonScript(scriptPath: string, args: string[]): Promise<any> {
  return new Promise((resolve, reject) => {
    const isWin = process.platform === 'win32'
    const candidates = isWin ? ['py', 'python'] : ['python3', 'python']

    let result = ''
    let error = ''
    let timeout: NodeJS.Timeout | null = null

    const trySpawn = (index: number) => {
      if (index >= candidates.length) {
        return reject(new Error(`No Python interpreter found. Tried: ${candidates.join(', ')}`))
      }

      const cmd = candidates[index]
      const child = spawn(cmd, [scriptPath, ...args])

      child.stdout.on('data', (data) => {
        result += data.toString()
      })

      child.stderr.on('data', (data) => {
        error += data.toString()
      })

      child.on('close', (code) => {
        if (timeout) clearTimeout(timeout)
        if (code === 0) {
          try {
            const parsed = JSON.parse(result.trim())
            resolve(parsed)
          } catch {
            reject(new Error(`Failed to parse Python output: ${result}`))
          }
        } else {
          reject(new Error(`Python script failed with code ${code}: ${error}`))
        }
      })

      child.on('error', (err: NodeJS.ErrnoException) => {
        // If command not found, try next candidate
        if (err.code === 'ENOENT') {
          trySpawn(index + 1)
        } else {
          reject(new Error(`Failed to start Python process (${cmd}): ${err.message}`))
        }
      })

      // Set timeout to prevent hanging
      timeout = setTimeout(() => {
        child.kill()
        reject(new Error('Python script timeout'))
      }, 30000)
    }

    trySpawn(0)
  })
}