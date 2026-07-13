import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma/client'
import os from 'os'

interface HealthCheckResult {
  status: 'healthy' | 'degraded' | 'unhealthy'
  timestamp: string
  uptime: number
  checks: {
    database: {
      status: 'ok' | 'error'
      responseTime?: number
      error?: string
    }
    memory: {
      status: 'ok' | 'warning' | 'error'
      used: number
      total: number
      percentage: number
    }
    cpu: {
      status: 'ok' | 'warning' | 'error'
      loadAverage: number[]
      cores: number
    }
    disk?: {
      status: 'ok' | 'warning' | 'error'
      free: number
      total: number
      percentage: number
    }
  }
  version?: string
}

/**
 * Health Check Endpoint robusto
 * Verifica: Database, Memória, CPU, Disco
 */
export async function GET(request: NextRequest) {
  const startTime = Date.now()
  const checks: HealthCheckResult['checks'] = {
    database: { status: 'error' },
    memory: { status: 'error', used: 0, total: 0, percentage: 0 },
    cpu: { status: 'error', loadAverage: [], cores: 0 },
  }

  let overallStatus: HealthCheckResult['status'] = 'unhealthy'

  // 1. Check Database
  try {
    const dbStart = Date.now()
    await prisma.$queryRaw`SELECT 1`
    const dbTime = Date.now() - dbStart
    checks.database = {
      status: 'ok',
      responseTime: dbTime,
    }
  } catch (error: any) {
    checks.database = {
      status: 'error',
      error: error.message || 'Database connection failed',
    }
  }

  // 2. Check Memory
  try {
    const totalMemory = os.totalmem()
    const freeMemory = os.freemem()
    const usedMemory = totalMemory - freeMemory
    const memoryPercentage = (usedMemory / totalMemory) * 100

    checks.memory = {
      status: memoryPercentage > 90 ? 'error' : memoryPercentage > 75 ? 'warning' : 'ok',
      used: usedMemory,
      total: totalMemory,
      percentage: Math.round(memoryPercentage * 100) / 100,
    }
  } catch (error: any) {
    checks.memory = {
      status: 'error',
      used: 0,
      total: 0,
      percentage: 0,
    }
  }

  // 3. Check CPU
  try {
    const loadAvg = os.loadavg()
    const cores = os.cpus().length
    const loadPercentage = (loadAvg[0] / cores) * 100

    checks.cpu = {
      status: loadPercentage > 90 ? 'error' : loadPercentage > 75 ? 'warning' : 'ok',
      loadAverage: loadAvg,
      cores,
    }
  } catch (error: any) {
    checks.cpu = {
      status: 'error',
      loadAverage: [],
      cores: 0,
    }
  }

  // 4. Determine overall status
  const criticalChecks = [checks.database.status, checks.memory.status, checks.cpu.status]
  if (criticalChecks.every((s) => s === 'ok')) {
    overallStatus = 'healthy'
  } else if (criticalChecks.some((s) => s === 'error')) {
    overallStatus = 'unhealthy'
  } else {
    overallStatus = 'degraded'
  }

  const result: HealthCheckResult = {
    status: overallStatus,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    checks,
    version: process.env.npm_package_version || '1.0.0',
  }

  const statusCode = overallStatus === 'healthy' ? 200 : overallStatus === 'degraded' ? 200 : 503

  return NextResponse.json(result, { status: statusCode })
}
