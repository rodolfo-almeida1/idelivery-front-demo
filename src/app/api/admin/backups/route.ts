import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import fs from 'fs'
import path from 'path'
import { exec } from 'child_process'

const BACKUP_DIR = process.env.BACKUP_DIR || '/var/backups/vixe-entrega'
/** Nomes válidos: backup_YYYYMMDD_HHMMSS.sql.gz */
const BACKUP_FILENAME_REGEX = /^backup_\d{8}_\d{6}\.sql\.gz$/

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') {
    return null
  }
  return session
}

/** GET - Listar backups disponíveis */
export async function GET() {
  try {
    const session = await ensureSuperAdmin()
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    if (!fs.existsSync(BACKUP_DIR)) {
      return NextResponse.json({ backups: [], message: 'Nenhum backup encontrado' })
    }

    const files = await fs.promises.readdir(BACKUP_DIR)
    const items: { filename: string; createdAt: string; sizeBytes: number; sizeFormatted: string }[] = []

    for (const filename of files) {
      if (!BACKUP_FILENAME_REGEX.test(filename)) continue
      const filePath = path.join(BACKUP_DIR, filename)
      const stat = await fs.promises.stat(filePath)
      items.push({
        filename,
        createdAt: stat.mtime.toISOString(),
        sizeBytes: stat.size,
        sizeFormatted: formatSize(stat.size),
      })
    }

    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

    return NextResponse.json({ backups: items, message: 'Backups listados com sucesso' })
  } catch (error) {
    console.error('[admin/backups] Erro ao listar:', error)
    return NextResponse.json({ error: 'Erro ao listar backups' }, { status: 500 })
  }
}

/** POST - Disparar backup manual */
export async function POST() {
  try {
    const session = await ensureSuperAdmin()
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const scriptPath = path.join(process.cwd(), 'scripts', 'backup-database.sh')
    if (!fs.existsSync(scriptPath)) {
      return NextResponse.json(
        { error: 'Script de backup não encontrado' },
        { status: 500 }
      )
    }

    const env = {
      ...process.env,
      BACKUP_DIR,
      RETENTION_DAYS: process.env.BACKUP_RETENTION_DAYS || '3',
    }

    // Executa em background para não travar a requisição
    exec(`bash ${scriptPath}`, { env }, (err) => {
      if (err) console.error('[admin/backups] Erro ao executar backup:', err)
    })

    return NextResponse.json({
      success: true,
      message: 'Backup iniciado. Verifique a lista em alguns instantes.',
    })
  } catch (error) {
    console.error('[admin/backups] Erro ao disparar backup:', error)
    return NextResponse.json({ error: 'Erro ao disparar backup' }, { status: 500 })
  }
}
