/**
 * Monitoring Integration Hook
 * Personal Journal MVP - Centralized monitoring for components
 */

import { useEffect, useCallback, useRef } from 'react';
import { performanceMonitor } from '../services/performance';
import { analytics } from '../services/analytics';
import { logger } from '../services/logging';
import { errorTracker, ErrorSeverity, ErrorCategory } from '../services/errorTracking';
import { useAuthStore } from '../stores/authStore';

// Hook options
interface UseMonitoringOptions {
  componentName: string;
  trackPageView?: boolean;
  trackPerformance?: boolean;
  trackUserActions?: boolean;
  autoErrorBoundary?: boolean;
}

// Performance timing result
interface PerformanceTiming {
  start: () => void;
  end: () => number | null;
  measure: (name: string) => number | null;
}

// User action tracking
interface UserActionTracker {
  trackClick: (element: string, context?: Record<string, any>) => void;
  trackFormSubmit: (formName: string, context?: Record<string, any>) => void;
  trackSearch: (query: string, results?: number) => void;
  trackFeatureUsage: (feature: string, context?: Record<string, any>) => void;
  trackNavigation: (from: string, to: string) => void;
}

// Error tracking
interface ErrorTracker {
  logError: (error: Error, context?: Record<string, any>) => void;
  logWarning: (message: string, context?: Record<string, any>) => void;
  logInfo: (message: string, context?: Record<string, any>) => void;
}

// Main hook return type
interface UseMonitoringReturn {
  performance: PerformanceTiming;
  userActions: UserActionTracker;
  errors: ErrorTracker;
  isMonitoringEnabled: boolean;
}

export function useMonitoring(options: UseMonitoringOptions): UseMonitoringReturn {
  const { componentName, trackPageView = true, trackPerformance = true, trackUserActions = true, autoErrorBoundary = true } = options;
  const { user } = useAuthStore();
  const mountTimeRef = useRef<number>(Date.now());
  const performanceMarkRef = useRef<string>(`${componentName}-mount`);

  // Initialize component monitoring
  useEffect(() => {
    const startTime = Date.now();
    
    // Mark component mount for performance tracking
    if (trackPerformance) {
      performanceMonitor.mark(performanceMarkRef.current);
    }

    // Track page view
    if (trackPageView) {
      analytics.trackPageView(window.location.pathname, {
        component: componentName,
        user_id: user?.id,
        timestamp: new Date().toISOString()
      });
    }

    // Log component mount
    logger.info('component', `${componentName} mounted`, {
      user_id: user?.id,
      pathname: window.location.pathname,
      mount_time: startTime
    });

    // Track component render performance
    if (trackPerformance) {
      const renderTime = Date.now() - startTime;
      performanceMonitor.recordMetric({
        name: `${componentName}-render-time`,
        value: renderTime,
        unit: 'ms',
        timestamp: Date.now(),
        context: {
          component: componentName,
          user_id: user?.id
        }
      });
    }

    // Cleanup on unmount
    return () => {
      const unmountTime = Date.now();
      const componentLifetime = Date.now() - mountTimeRef.current;

      // Track component unmount
      logger.info('component', `${componentName} unmounted`, {
        user_id: user?.id,
        lifetime: componentLifetime,
        unmount_time: unmountTime
      });

      // Track component lifetime
      analytics.trackEvent('component_lifetime', {
        component: componentName,
        lifetime: componentLifetime,
        user_id: user?.id
      });

      if (trackPerformance) {
        performanceMonitor.mark(`${componentName}-unmount`);
        performanceMonitor.measure(
          `${componentName}-lifetime`,
          performanceMarkRef.current,
          `${componentName}-unmount`
        );
      }
    };
  }, [componentName, trackPageView, trackPerformance, user?.id]);

  // Error boundary effect
  useEffect(() => {
    if (!autoErrorBoundary) return;

    const handleError = (event: ErrorEvent) => {
      errorTracker.logError({
        message: event.message,
        severity: ErrorSeverity.HIGH,
        category: ErrorCategory.COMPONENT,
        context: {
          component: componentName,
          filename: event.filename,
          lineno: event.lineno,
          colno: event.colno,
          user_id: user?.id
        },
        stack: event.error?.stack
      });
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      errorTracker.logError({
        message: `Unhandled promise rejection: ${event.reason}`,
        severity: ErrorSeverity.MEDIUM,
        category: ErrorCategory.PROMISE,
        context: {
          component: componentName,
          reason: event.reason,
          user_id: user?.id
        }
      });
    };

    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, [componentName, autoErrorBoundary, user?.id]);

  // Performance timing utilities
  const performance = useCallback((): PerformanceTiming => {
    let startMark: string | null = null;

    return {
      start: () => {
        startMark = `${componentName}-action-${Date.now()}`;
        performanceMonitor.mark(startMark);
      },
      
      end: () => {
        if (!startMark) return null;
        const endMark = `${startMark}-end`;
        performanceMonitor.mark(endMark);
        return performanceMonitor.measure(`${startMark}-duration`, startMark, endMark);
      },
      
      measure: (name: string) => {
        if (!startMark) return null;
        const endMark = `${startMark}-${name}-end`;
        performanceMonitor.mark(endMark);
        return performanceMonitor.measure(`${componentName}-${name}`, startMark, endMark);
      }
    };
  }, [componentName]);

  // User action tracking utilities
  const userActions = useCallback((): UserActionTracker => ({
    trackClick: (element: string, context?: Record<string, any>) => {
      if (!trackUserActions) return;
      
      analytics.trackEvent('user_click', {
        component: componentName,
        element,
        user_id: user?.id,
        timestamp: new Date().toISOString(),
        ...context
      });
      
      logger.logUserAction('click', {
        component: componentName,
        element,
        user_id: user?.id,
        ...context
      });
    },
    
    trackFormSubmit: (formName: string, context?: Record<string, any>) => {
      if (!trackUserActions) return;
      
      analytics.trackEvent('form_submit', {
        component: componentName,
        form: formName,
        user_id: user?.id,
        timestamp: new Date().toISOString(),
        ...context
      });
      
      logger.logUserAction('form_submit', {
        component: componentName,
        form: formName,
        user_id: user?.id,
        ...context
      });
    },
    
    trackSearch: (query: string, results?: number) => {
      if (!trackUserActions) return;
      
      analytics.trackEvent('search', {
        component: componentName,
        query: query.substring(0, 100), // Limit query length for privacy
        results_count: results,
        user_id: user?.id,
        timestamp: new Date().toISOString()
      });
      
      logger.logUserAction('search', {
        component: componentName,
        query_length: query.length,
        results_count: results,
        user_id: user?.id
      });
    },
    
    trackFeatureUsage: (feature: string, context?: Record<string, any>) => {
      if (!trackUserActions) return;
      
      analytics.trackEvent('feature_usage', {
        component: componentName,
        feature,
        user_id: user?.id,
        timestamp: new Date().toISOString(),
        ...context
      });
      
      logger.logUserAction('feature_usage', {
        component: componentName,
        feature,
        user_id: user?.id,
        ...context
      });
    },
    
    trackNavigation: (from: string, to: string) => {
      if (!trackUserActions) return;
      
      analytics.trackEvent('navigation', {
        component: componentName,
        from,
        to,
        user_id: user?.id,
        timestamp: new Date().toISOString()
      });
      
      logger.logUserAction('navigation', {
        component: componentName,
        from,
        to,
        user_id: user?.id
      });
    }
  }), [componentName, trackUserActions, user?.id]);

  // Error tracking utilities
  const errors = useCallback((): ErrorTracker => ({
    logError: (error: Error, context?: Record<string, any>) => {
      errorTracker.logError({
        message: error.message,
        severity: ErrorSeverity.HIGH,
        category: ErrorCategory.COMPONENT,
        context: {
          component: componentName,
          user_id: user?.id,
          ...context
        },
        stack: error.stack
      });
      
      logger.error('component', `Error in ${componentName}`, {
        error: error.message,
        stack: error.stack,
        user_id: user?.id,
        ...context
      });
    },
    
    logWarning: (message: string, context?: Record<string, any>) => {
      logger.warn('component', `Warning in ${componentName}: ${message}`, {
        user_id: user?.id,
        ...context
      });
      
      analytics.trackEvent('component_warning', {
        component: componentName,
        message,
        user_id: user?.id,
        ...context
      });
    },
    
    logInfo: (message: string, context?: Record<string, any>) => {
      logger.info('component', `Info from ${componentName}: ${message}`, {
        user_id: user?.id,
        ...context
      });
    }
  }), [componentName, user?.id]);

  return {
    performance: performance(),
    userActions: userActions(),
    errors: errors(),
    isMonitoringEnabled: true
  };
}

// Specialized hooks for common use cases

// Hook for page components
export function usePageMonitoring(pageName: string) {
  return useMonitoring({
    componentName: pageName,
    trackPageView: true,
    trackPerformance: true,
    trackUserActions: true,
    autoErrorBoundary: true
  });
}

// Hook for form components
export function useFormMonitoring(formName: string) {
  const monitoring = useMonitoring({
    componentName: formName,
    trackPageView: false,
    trackPerformance: true,
    trackUserActions: true,
    autoErrorBoundary: true
  });

  const trackFormStart = useCallback(() => {
    monitoring.userActions.trackFeatureUsage('form_start', { form: formName });
  }, [monitoring.userActions, formName]);

  const trackFormValidation = useCallback((isValid: boolean, errors?: string[]) => {
    monitoring.userActions.trackFeatureUsage('form_validation', {
      form: formName,
      is_valid: isValid,
      error_count: errors?.length || 0
    });
  }, [monitoring.userActions, formName]);

  const trackFormSubmit = useCallback((success: boolean, context?: Record<string, any>) => {
    monitoring.userActions.trackFormSubmit(formName, {
      success,
      ...context
    });
  }, [monitoring.userActions, formName]);

  return {
    ...monitoring,
    trackFormStart,
    trackFormValidation,
    trackFormSubmit
  };
}

// Hook for API operations
export function useApiMonitoring(apiName: string) {
  const monitoring = useMonitoring({
    componentName: `api-${apiName}`,
    trackPageView: false,
    trackPerformance: true,
    trackUserActions: false,
    autoErrorBoundary: true
  });

  const trackApiCall = useCallback(async <T>(
    operation: string,
    apiCall: () => Promise<T>,
    context?: Record<string, any>
  ): Promise<T> => {
    const timing = monitoring.performance;
    timing.start();

    try {
      const result = await apiCall();
      const duration = timing.end();
      
      analytics.trackEvent('api_success', {
        api: apiName,
        operation,
        duration,
        ...context
      });
      
      logger.logApiRequest('POST', operation, 200, duration, {
        api: apiName,
        ...context
      });
      
      return result;
    } catch (error) {
      const duration = timing.end();
      
      monitoring.errors.logError(error as Error, {
        api: apiName,
        operation,
        duration,
        ...context
      });
      
      analytics.trackEvent('api_error', {
        api: apiName,
        operation,
        duration,
        error: (error as Error).message,
        ...context
      });
      
      throw error;
    }
  }, [monitoring, apiName]);

  return {
    ...monitoring,
    trackApiCall
  };
}