import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth/options'
import fs from 'fs'
import path from 'path'

const BACKUP_DIR = process.env.BACKUP_DIR || '/var/backups/vixe-entrega'
/** Nomes válidos: backup_YYYYMMDD_HHMMSS.sql.gz */
const BACKUP_FILENAME_REGEX = /^backup_\d{8}_\d{6}\.sql\.gz$/

async function ensureSuperAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== 'SUPER_ADMIN') {
    return null
  }
  return session
}

/** GET - Baixar arquivo de backup */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  try {
    const session = await ensureSuperAdmin()
    if (!session) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { filename } = await params
    if (!filename || !BACKUP_FILENAME_REGEX.test(filename)) {
      return NextResponse.json({ error: 'Nome de arquivo inválido' }, { status: 400 })
    }

    const filePath = path.join(BACKUP_DIR, filename)
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'Backup não encontrado' }, { status: 404 })
    }

    const fileBuffer = await fs.promises.readFile(filePath)
    return new NextResponse(fileBuffer, {
      headers: {
        'Content-Type': 'application/gzip',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    console.error('[admin/backups/download] Erro:', error)
    return NextResponse.json({ error: 'Erro ao baixar backup' }, { status: 500 })
  }
}
