/**
 * Error Tracking and Monitoring Service
 * Personal Journal MVP - Comprehensive error handling and logging
 */

import { supabase } from './supabase';

// Error severity levels
export enum ErrorSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

// Error categories
export enum ErrorCategory {
  VALIDATION = 'validation',
  AUTHENTICATION = 'authentication',
  AUTHORIZATION = 'authorization',
  DATABASE = 'database',
  NETWORK = 'network',
  BUSINESS_LOGIC = 'business_logic',
  SYSTEM = 'system',
  PERFORMANCE = 'performance',
  COMPONENT = 'component',
  PROMISE = 'promise',
  UNKNOWN = 'unknown'
}

// Error context interface
interface ErrorContext {
  userId?: string;
  user_id?: string;
  sessionId?: string;
  userAgent?: string;
  url?: string;
  timestamp?: string;
  value?: number;
  threshold?: number;
  filename?: string;
  lineno?: number;
  colno?: number;
  query?: string;
  field?: string;
  timeframe?: string;
  event?: string;
  batchSize?: number;
  data?: any;
  component?: string;
  reason?: any;
  additionalData?: Record<string, any>;
}

// Error log interface
interface ErrorLog {
  id?: string;
  message: string;
  stack?: string;
  severity: ErrorSeverity;
  category: ErrorCategory;
  context: ErrorContext;
  resolved?: boolean;
  created_at?: string;
}

// Performance metrics interface
interface PerformanceMetric {
  id?: string;
  metric_name: string;
  value: number;
  unit: string;
  context: Record<string, any>;
  created_at?: string;
}

class ErrorTrackingService {
  private isInitialized = false;
  private errorQueue: ErrorLog[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private sessionId: string;
  private isProduction: boolean;
  private maxRetries = 3;
  private retryDelay = 1000;

  constructor() {
    this.sessionId = this.generateSessionId();
    this.isProduction = import.meta.env.PROD;
    this.setupGlobalErrorHandlers();
  }

  initialize(): void {
    if (this.isInitialized) return;
    
    this.setupGlobalErrorHandlers();
    this.startFlushTimer();
    this.isInitialized = true;
  }
  
  private startFlushTimer(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
    }
    this.flushTimer = setTimeout(() => this.flushErrorQueue(), 30000); // 30 seconds
  }
  
  private async flushErrorQueue(): Promise<void> {
    if (this.errorQueue.length === 0) return;
    
    const batch = [...this.errorQueue];
    this.errorQueue = [];
    
    try {
      for (const errorLog of batch) {
        await this.storeErrorLog(errorLog);
      }
    } catch (error) {
      // Re-queue failed errors
      this.errorQueue.unshift(...batch);
      console.error('Failed to flush error queue:', error);
    }
    
    // Restart timer
    this.startFlushTimer();
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private setupGlobalErrorHandlers(): void {
    // Handle unhandled JavaScript errors
    window.addEventListener('error', (event) => {
      this.logError({
        message: event.message,
        stack: event.error?.stack,
        severity: ErrorSeverity.HIGH,
        category: ErrorCategory.UNKNOWN,
        context: {
          filename: event.filename,
          lineno: event.lineno,
          colno: event.colno,
          url: window.location.href,
          userAgent: navigator.userAgent,
          sessionId: this.sessionId,
          timestamp: new Date().toISOString()
        }
      });
    });

    // Handle unhandled promise rejections
    window.addEventListener('unhandledrejection', (event) => {
      this.logError({
        message: `Unhandled Promise Rejection: ${event.reason}`,
        stack: event.reason?.stack,
        severity: ErrorSeverity.HIGH,
        category: ErrorCategory.UNKNOWN,
        context: {
          url: window.location.href,
          userAgent: navigator.userAgent,
          sessionId: this.sessionId,
          timestamp: new Date().toISOString()
        }
      });
    });

    // Handle network errors
    window.addEventListener('offline', () => {
      this.logError({
        message: 'Network connection lost',
        severity: ErrorSeverity.MEDIUM,
        category: ErrorCategory.NETWORK,
        context: {
          url: window.location.href,
          sessionId: this.sessionId,
          timestamp: new Date().toISOString()
        }
      });
    });
  }

  // Main error logging method
  async logError(errorLog: Omit<ErrorLog, 'id' | 'created_at'>): Promise<void> {
    try {
      // Add current user context if available
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        errorLog.context.userId = user.id;
      }

      // Log to console in development
      if (!this.isProduction) {
        console.group(`🚨 Error [${errorLog.severity.toUpperCase()}]`);
        console.error('Message:', errorLog.message);
        console.error('Category:', errorLog.category);
        console.error('Context:', errorLog.context);
        if (errorLog.stack) {
          console.error('Stack:', errorLog.stack);
        }
        console.groupEnd();
      }

      // Store in Supabase with retry logic
      await this.retryOperation(() => this.storeErrorLog(errorLog));

      // Send critical errors to external monitoring (if configured)
      if (errorLog.severity === ErrorSeverity.CRITICAL) {
        await this.sendCriticalAlert(errorLog);
      }

    } catch (error) {
      console.error('Failed to log error:', error);
      // Fallback to local storage
      this.storeErrorLocally(errorLog);
    }
  }

  // Store error in Supabase
  private async storeErrorLog(errorLog: Omit<ErrorLog, 'id' | 'created_at'>): Promise<void> {
    const { error } = await supabase
      .from('error_logs')
      .insert({
        message: errorLog.message,
        stack: errorLog.stack,
        severity: errorLog.severity,
        category: errorLog.category,
        context: errorLog.context,
        resolved: false
      });

    if (error) {
      throw new Error(`Failed to store error log: ${error.message}`);
    }
  }

  // Fallback local storage for errors
  private storeErrorLocally(errorLog: Omit<ErrorLog, 'id' | 'created_at'>): void {
    try {
      const localErrors = JSON.parse(localStorage.getItem('error_logs') || '[]');
      localErrors.push({
        ...errorLog,
        id: `local_${Date.now()}`,
        created_at: new Date().toISOString()
      });
      
      // Keep only last 50 errors locally
      if (localErrors.length > 50) {
        localErrors.splice(0, localErrors.length - 50);
      }
      
      localStorage.setItem('error_logs', JSON.stringify(localErrors));
    } catch (error) {
      console.error('Failed to store error locally:', error);
    }
  }

  // Retry operation with exponential backoff
  private async retryOperation<T>(operation: () => Promise<T>): Promise<T> {
    let lastError: Error;
    
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error as Error;
        
        if (attempt === this.maxRetries) {
          throw lastError;
        }
        
        // Exponential backoff
        const delay = this.retryDelay * Math.pow(2, attempt - 1);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    
    throw lastError!;
  }

  // Send critical alerts (placeholder for external services)
  private async sendCriticalAlert(errorLog: Omit<ErrorLog, 'id' | 'created_at'>): Promise<void> {
    // This could integrate with services like Sentry, Rollbar, or custom webhooks
    console.warn('Critical error detected:', errorLog.message);
    
    // Example: Send to webhook or external monitoring service
    // await fetch('/api/alerts/critical', {
    //   method: 'POST',
    //   headers: { 'Content-Type': 'application/json' },
    //   body: JSON.stringify(errorLog)
    // });
  }

  // Log performance metrics
  async logPerformanceMetric(metric: Omit<PerformanceMetric, 'id' | 'created_at'>): Promise<void> {
    try {
      const { error } = await supabase
        .from('performance_metrics')
        .insert({
          metric_name: metric.metric_name,
          value: metric.value,
          unit: metric.unit,
          context: {
            ...metric.context,
            sessionId: this.sessionId,
            url: window.location.href,
            timestamp: new Date().toISOString()
          }
        });

      if (error) {
        console.error('Failed to log performance metric:', error);
      }
    } catch (error) {
      console.error('Error logging performance metric:', error);
    }
  }

  // Get error statistics
  async getErrorStats(timeframe: '1h' | '24h' | '7d' | '30d' = '24h'): Promise<any> {
    try {
      const timeMap = {
        '1h': '1 hour',
        '24h': '1 day',
        '7d': '7 days',
        '30d': '30 days'
      };

      const { data, error } = await supabase
        .from('error_logs')
        .select('severity, category, created_at')
        .gte('created_at', `now() - interval '${timeMap[timeframe]}'`);

      if (error) {
        throw error;
      }

      // Process statistics
      const stats = {
        total: data.length,
        bySeverity: {} as Record<string, number>,
        byCategory: {} as Record<string, number>
      };

      data.forEach(log => {
        stats.bySeverity[log.severity] = (stats.bySeverity[log.severity] || 0) + 1;
        stats.byCategory[log.category] = (stats.byCategory[log.category] || 0) + 1;
      });

      return stats;
    } catch (error) {
      console.error('Failed to get error stats:', error);
      return null;
    }
  }

  // Sync local errors to remote when connection is restored
  async syncLocalErrors(): Promise<void> {
    try {
      const localErrors = JSON.parse(localStorage.getItem('error_logs') || '[]');
      
      if (localErrors.length === 0) return;

      for (const error of localErrors) {
        try {
          await this.storeErrorLog(error);
        } catch (err) {
          console.error('Failed to sync local error:', err);
        }
      }

      // Clear local storage after successful sync
      localStorage.removeItem('error_logs');
      console.log(`Synced ${localErrors.length} local errors to remote`);
    } catch (error) {
      console.error('Failed to sync local errors:', error);
    }
  }

  // Utility methods for common error scenarios
  logAuthError(message: string, additionalData?: Record<string, any>): void {
    this.logError({
      message,
      severity: ErrorSeverity.HIGH,
      category: ErrorCategory.AUTHENTICATION,
      context: {
        url: window.location.href,
        sessionId: this.sessionId,
        timestamp: new Date().toISOString(),
        additionalData
      }
    });
  }

  logDatabaseError(message: string, query?: string, additionalData?: Record<string, any>): void {
    this.logError({
      message,
      severity: ErrorSeverity.HIGH,
      category: ErrorCategory.DATABASE,
      context: {
        url: window.location.href,
        sessionId: this.sessionId,
        timestamp: new Date().toISOString(),
        query,
        additionalData
      }
    });
  }

  logValidationError(message: string, field?: string, value?: any): void {
    this.logError({
      message,
      severity: ErrorSeverity.MEDIUM,
      category: ErrorCategory.VALIDATION,
      context: {
        url: window.location.href,
        sessionId: this.sessionId,
        timestamp: new Date().toISOString(),
        field,
        value
      }
    });
  }
}

// Create singleton instance
export const errorTracker = new ErrorTrackingService();

// Export utility functions
export const logError = (error: Error, category: ErrorCategory = ErrorCategory.UNKNOWN, severity: ErrorSeverity = ErrorSeverity.MEDIUM) => {
  errorTracker.logError({
    message: error.message,
    stack: error.stack,
    severity,
    category,
    context: {
      url: window.location.href,
      timestamp: new Date().toISOString()
    }
  });
};

export const logPerformance = (metricName: string, value: number, unit: string = 'ms', context: Record<string, any> = {}) => {
  errorTracker.logPerformanceMetric({
    metric_name: metricName,
    value,
    unit,
    context
  });
};