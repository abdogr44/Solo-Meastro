/**
 * Centralized Logging Service
 * Personal Journal MVP - Comprehensive logging system
 */

import { supabase } from './supabase';
import { errorTracker, ErrorSeverity } from './errorTracking';

// Log levels
export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

// Log categories
export type LogCategory = 
  | 'auth'
  | 'database'
  | 'api'
  | 'ui'
  | 'performance'
  | 'security'
  | 'system'
  | 'user_action'
  | 'business_logic'
  | 'component'
  | 'app';

// Log entry interface
export interface LogEntry {
  id?: string;
  timestamp: string;
  level: LogLevel;
  category: LogCategory;
  message: string;
  context?: Record<string, any>;
  user_id?: string;
  session_id?: string;
  request_id?: string;
  source?: string;
  stack_trace?: string;
  metadata?: Record<string, any>;
}

// Log configuration
interface LogConfig {
  enableConsole: boolean;
  enableRemote: boolean;
  enableLocalStorage: boolean;
  maxLocalStorageEntries: number;
  logLevel: LogLevel;
  batchSize: number;
  flushInterval: number;
  retryAttempts: number;
}

class LoggingService {
  private config: LogConfig;
  private logBuffer: LogEntry[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private sessionId: string;
  private requestCounter = 0;

  constructor() {
    this.config = {
      enableConsole: process.env.NODE_ENV === 'development',
      enableRemote: true,
      enableLocalStorage: true,
      maxLocalStorageEntries: 1000,
      logLevel: process.env.NODE_ENV === 'development' ? 'debug' : 'info',
      batchSize: 10,
      flushInterval: 5000, // 5 seconds
      retryAttempts: 3
    };

    this.sessionId = this.generateSessionId();
    this.startFlushTimer();
    this.setupGlobalErrorHandlers();
  }

  // Generate unique session ID
  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Generate unique request ID
  private generateRequestId(): string {
    this.requestCounter++;
    return `req_${this.sessionId}_${this.requestCounter}`;
  }

  // Check if log level should be processed
  private shouldLog(level: LogLevel): boolean {
    const levels: LogLevel[] = ['debug', 'info', 'warn', 'error', 'fatal'];
    const currentLevelIndex = levels.indexOf(this.config.logLevel);
    const logLevelIndex = levels.indexOf(level);
    return logLevelIndex >= currentLevelIndex;
  }

  // Core logging method
  private async log(
    level: LogLevel,
    category: LogCategory,
    message: string,
    context?: Record<string, any>,
    error?: Error
  ): Promise<void> {
    if (!this.shouldLog(level)) return;

    const logEntry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      category,
      message,
      context,
      session_id: this.sessionId,
      request_id: this.generateRequestId(),
      source: this.getCallerInfo(),
      stack_trace: error?.stack,
      metadata: {
        userAgent: navigator.userAgent,
        url: window.location.href,
        timestamp_ms: Date.now()
      }
    };

    // Add user ID if available
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        logEntry.user_id = user.id;
      }
    } catch {
      // Ignore auth errors in logging
    }

    // Console logging
    if (this.config.enableConsole) {
      this.logToConsole(logEntry);
    }

    // Local storage logging
    if (this.config.enableLocalStorage) {
      this.logToLocalStorage(logEntry);
    }

    // Remote logging (buffered)
    if (this.config.enableRemote) {
      this.addToBuffer(logEntry);
    }
  }

  // Get caller information
  private getCallerInfo(): string {
    const stack = new Error().stack;
    if (!stack) return 'unknown';
    
    const lines = stack.split('\n');
    // Skip the first few lines (Error, getCallerInfo, log method)
    for (let i = 3; i < lines.length; i++) {
      const line = lines[i];
      if (line && !line.includes('LoggingService')) {
        const match = line.match(/at\s+(.+?)\s+\((.+?):(\d+):(\d+)\)/);
        if (match) {
          const [, functionName, fileName, lineNumber] = match;
          return `${functionName} (${fileName.split('/').pop()}:${lineNumber})`;
        }
      }
    }
    return 'unknown';
  }

  // Console logging with colors
  private logToConsole(entry: LogEntry): void {
    const colors = {
      debug: '#6b7280',
      info: '#3b82f6',
      warn: '#f59e0b',
      error: '#ef4444',
      fatal: '#dc2626'
    };

    const style = `color: ${colors[entry.level]}; font-weight: bold;`;
    const timestamp = new Date(entry.timestamp).toLocaleTimeString();
    
    console.log(
      `%c[${timestamp}] ${entry.level.toUpperCase()} [${entry.category}]`,
      style,
      entry.message,
      entry.context || ''
    );

    if (entry.stack_trace) {
      console.log('%cStack trace:', 'color: #6b7280;', entry.stack_trace);
    }
  }

  // Local storage logging
  private logToLocalStorage(entry: LogEntry): void {
    try {
      const key = 'app_logs';
      const existingLogs = JSON.parse(localStorage.getItem(key) || '[]');
      
      existingLogs.push(entry);
      
      // Maintain max entries limit
      if (existingLogs.length > this.config.maxLocalStorageEntries) {
        existingLogs.splice(0, existingLogs.length - this.config.maxLocalStorageEntries);
      }
      
      localStorage.setItem(key, JSON.stringify(existingLogs));
    } catch (error) {
      console.warn('Failed to save log to localStorage:', error);
    }
  }

  // Add to buffer for remote logging
  private addToBuffer(entry: LogEntry): void {
    this.logBuffer.push(entry);
    
    if (this.logBuffer.length >= this.config.batchSize) {
      this.flushLogs();
    }
  }

  // Flush logs to remote storage
  private async flushLogs(): Promise<void> {
    if (this.logBuffer.length === 0) return;

    const logsToFlush = [...this.logBuffer];
    this.logBuffer = [];

    try {
      // Insert logs into Supabase
      const { error } = await supabase
        .from('system_logs')
        .insert(logsToFlush.map(log => ({
          timestamp: log.timestamp,
          level: log.level,
          category: log.category,
          message: log.message,
          context: log.context,
          user_id: log.user_id,
          session_id: log.session_id,
          request_id: log.request_id,
          source: log.source,
          stack_trace: log.stack_trace,
          metadata: log.metadata
        })));

      if (error) {
        throw error;
      }

    } catch (error) {
      console.warn('Failed to flush logs to remote storage:', error);
      
      // Re-add failed logs to buffer for retry
      this.logBuffer.unshift(...logsToFlush);
      
      // Limit buffer size to prevent memory issues
      if (this.logBuffer.length > this.config.batchSize * 5) {
        this.logBuffer = this.logBuffer.slice(-this.config.batchSize * 3);
      }
    }
  }

  // Start flush timer
  private startFlushTimer(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    
    this.flushTimer = setInterval(() => {
      this.flushLogs();
    }, this.config.flushInterval);
  }

  // Setup global error handlers
  private setupGlobalErrorHandlers(): void {
    // Unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
      this.error('system', 'Unhandled promise rejection', {
        reason: event.reason,
        promise: event.promise
      });
    });

    // Global errors
    window.addEventListener('error', (event) => {
      this.error('system', 'Global error', {
        message: event.message,
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
        error: event.error
      });
    });
  }

  // Public logging methods
  debug(category: LogCategory, message: string, context?: Record<string, any>): void {
    this.log('debug', category, message, context);
  }

  info(category: LogCategory, message: string, context?: Record<string, any>): void {
    this.log('info', category, message, context);
  }

  warn(category: LogCategory, message: string, context?: Record<string, any>): void {
    this.log('warn', category, message, context);
  }

  error(category: LogCategory, message: string, context?: Record<string, any>, error?: Error): void {
    this.log('error', category, message, context, error);
    
    // Also send to error tracker for critical errors
    if (error) {
      errorTracker.logError({
        message,
        stack: error.stack,
        severity: ErrorSeverity.MEDIUM,
        category: category as any,
        context: {
          ...context,
          sessionId: this.sessionId
        }
      });
    }
  }

  fatal(category: LogCategory, message: string, context?: Record<string, any>, error?: Error): void {
    this.log('fatal', category, message, context, error);
    
    // Always send fatal errors to error tracker
    errorTracker.logError({
      message,
      stack: error?.stack,
      severity: ErrorSeverity.CRITICAL,
      category: category as any,
      context: {
        ...context,
        sessionId: this.sessionId
      }
    });
    
    // Force immediate flush for fatal errors
    this.flushLogs();
  }

  // Performance logging
  logPerformance(
    operation: string,
    duration: number,
    context?: Record<string, any>
  ): void {
    this.info('performance', `${operation} completed`, {
      duration_ms: duration,
      ...context
    });
  }

  // User action logging
  logUserAction(
    action: string,
    context?: Record<string, any>
  ): void {
    this.info('user_action', action, context);
  }

  // API request logging
  logApiRequest(
    method: string,
    url: string,
    status: number,
    duration: number,
    context?: Record<string, any>
  ): void {
    const level = status >= 400 ? 'error' : status >= 300 ? 'warn' : 'info';
    this.log(level, 'api', `${method} ${url} - ${status}`, {
      method,
      url,
      status,
      duration_ms: duration,
      ...context
    });
  }

  // Get logs from local storage
  getLocalLogs(): LogEntry[] {
    try {
      return JSON.parse(localStorage.getItem('app_logs') || '[]');
    } catch {
      return [];
    }
  }

  // Clear local logs
  clearLocalLogs(): void {
    localStorage.removeItem('app_logs');
  }

  // Update configuration
  updateConfig(newConfig: Partial<LogConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    if (newConfig.flushInterval) {
      this.startFlushTimer();
    }
  }

  // Force flush all pending logs
  async forceFlush(): Promise<void> {
    await this.flushLogs();
  }

  // Cleanup
  destroy(): void {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
    
    // Flush any remaining logs
    this.flushLogs();
  }
}

// Create singleton instance
export const logger = new LoggingService();

// Export for testing
export { LoggingService };