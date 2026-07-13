/**
 * Sistema de Logs Estruturados
 * Logs formatados para fácil análise e debugging
 */

export enum LogLevel {
  DEBUG = 'debug',
  INFO = 'info',
  WARN = 'warn',
  ERROR = 'error',
  FATAL = 'fatal',
}

interface LogContext {
  [key: string]: any
}

class Logger {
  private formatLog(level: LogLevel, message: string, context?: LogContext, error?: Error) {
    const timestamp = new Date().toISOString()
    const logEntry = {
      timestamp,
      level: level.toUpperCase(),
      message,
      ...(context && { context }),
      ...(error && {
        error: {
          name: error.name,
          message: error.message,
          stack: error.stack,
        },
      }),
      pid: process.pid,
      env: process.env.NODE_ENV,
    }

    return JSON.stringify(logEntry)
  }

  private writeLog(level: LogLevel, message: string, context?: LogContext, error?: Error) {
    const logLine = this.formatLog(level, message, context, error)
    
    // Em produção, escreve em arquivo ou serviço de logs
    // Em desenvolvimento, escreve no console
    if (process.env.NODE_ENV === 'production') {
      // TODO: Integrar com serviço de logs (ELK, CloudWatch, etc)
      console.log(logLine)
    } else {
      const colorMap: Record<LogLevel, string> = {
        [LogLevel.DEBUG]: '\x1b[36m', // Cyan
        [LogLevel.INFO]: '\x1b[32m', // Green
        [LogLevel.WARN]: '\x1b[33m', // Yellow
        [LogLevel.ERROR]: '\x1b[31m', // Red
        [LogLevel.FATAL]: '\x1b[35m', // Magenta
      }
      const reset = '\x1b[0m'
      console.log(`${colorMap[level]}${logLine}${reset}`)
    }
  }

  debug(message: string, context?: LogContext) {
    this.writeLog(LogLevel.DEBUG, message, context)
  }

  info(message: string, context?: LogContext) {
    this.writeLog(LogLevel.INFO, message, context)
  }

  warn(message: string, context?: LogContext) {
    this.writeLog(LogLevel.WARN, message, context)
  }

  error(message: string, error?: Error, context?: LogContext) {
    this.writeLog(LogLevel.ERROR, message, context, error)
  }

  fatal(message: string, error?: Error, context?: LogContext) {
    this.writeLog(LogLevel.FATAL, message, context, error)
    // Fatal errors podem requerer ação imediata
    // TODO: Enviar alerta crítico
  }
}

export const logger = new Logger()
