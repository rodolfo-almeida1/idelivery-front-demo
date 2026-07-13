import { format } from 'date-fns'
import ptBR from 'date-fns/locale/pt-BR'
import { utcToZonedTime } from 'date-fns-tz'
import { APP_TIME_ZONE } from '@/lib/utils/brazil-time'

/** Título padrão estilo Criart: `dd/MM/yy - HH:mm` em horário de Brasília. */
export function formatStudioProjectDefaultTitle(d: Date = new Date()): string {
  return format(utcToZonedTime(d, APP_TIME_ZONE), 'dd/MM/yy - HH:mm')
}

export function formatStudioLongDate(d: Date): string {
  return format(utcToZonedTime(d, APP_TIME_ZONE), "d 'de' MMMM 'de' yyyy", { locale: ptBR })
}
