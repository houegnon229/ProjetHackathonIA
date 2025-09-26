// Logger utilitaire pour l'application

export enum LogLevel {
  ERROR = 'error',
  WARN = 'warn',
  INFO = 'info',
  DEBUG = 'debug',
}

export interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  service?: string;
  metadata?: Record<string, any>;
}

class Logger {
  private service: string;

  constructor(service: string = 'api') {
    this.service = service;
  }

  private formatMessage(level: LogLevel, message: string, metadata?: Record<string, any>): LogEntry {
    return {
      level,
      message,
      timestamp: new Date().toISOString(),
      service: this.service,
      metadata,
    };
  }

  private log(level: LogLevel, message: string, metadata?: Record<string, any>): void {
    const logEntry = this.formatMessage(level, message, metadata);
    
    // En développement, afficher dans la console
    if (process.env.NODE_ENV === 'development') {
      console.log(JSON.stringify(logEntry, null, 2));
    }
    
    // En production, vous pourriez envoyer vers un service de logging
    // comme Winston, Pino, ou un service externe
  }

  error(message: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.ERROR, message, metadata);
  }

  warn(message: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.WARN, message, metadata);
  }

  info(message: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.INFO, message, metadata);
  }

  debug(message: string, metadata?: Record<string, any>): void {
    this.log(LogLevel.DEBUG, message, metadata);
  }
}

// Export d'instances par service
export const apiLogger = new Logger('api');
export const documentLogger = new Logger('documents');
export const cartographyLogger = new Logger('cartography');
export const aiLogger = new Logger('ai');
export const notificationLogger = new Logger('notifications');
