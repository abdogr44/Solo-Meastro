/**
 * Performance Monitoring Service
 * Personal Journal MVP - Application performance tracking
 */

import { analytics } from './analytics';
import { logger } from './logging';
import { errorTracker, ErrorSeverity, ErrorCategory } from './errorTracking';

// Performance metric types
export interface PerformanceMetric {
  name: string;
  value: number;
  unit: string;
  timestamp: number;
  context?: Record<string, any>;
}

// Performance thresholds
interface PerformanceThresholds {
  pageLoadTime: { warning: number; critical: number };
  apiResponseTime: { warning: number; critical: number };
  renderTime: { warning: number; critical: number };
  memoryUsage: { warning: number; critical: number };
  bundleSize: { warning: number; critical: number };
}

// Performance observer entry types
type PerformanceEntryType = 
  | 'navigation'
  | 'resource'
  | 'measure'
  | 'mark'
  | 'paint'
  | 'largest-contentful-paint'
  | 'first-input'
  | 'layout-shift';

class PerformanceMonitoringService {
  private observers: Map<string, PerformanceObserver> = new Map();
  private metrics: Map<string, PerformanceMetric[]> = new Map();
  private thresholds: PerformanceThresholds;
  private isEnabled: boolean;
  private startTime: number;

  constructor() {
    this.thresholds = {
      pageLoadTime: { warning: 2000, critical: 5000 },
      apiResponseTime: { warning: 1000, critical: 3000 },
      renderTime: { warning: 100, critical: 300 },
      memoryUsage: { warning: 50 * 1024 * 1024, critical: 100 * 1024 * 1024 }, // 50MB/100MB
      bundleSize: { warning: 1024 * 1024, critical: 2 * 1024 * 1024 } // 1MB/2MB
    };

    this.isEnabled = 'performance' in window && 'PerformanceObserver' in window;
    this.startTime = performance.now();

    if (this.isEnabled) {
      this.initializeObservers();
      this.trackInitialMetrics();
    }
  }

  // Initialize performance observers
  private initializeObservers(): void {
    try {
      // Navigation timing
      this.createObserver('navigation', (entries) => {
        entries.forEach((entry) => {
          if (entry.entryType === 'navigation') {
            const navEntry = entry as PerformanceNavigationTiming;
            this.recordNavigationMetrics(navEntry);
          }
        });
      });

      // Resource timing
      this.createObserver('resource', (entries) => {
        entries.forEach((entry) => {
          if (entry.entryType === 'resource') {
            const resourceEntry = entry as PerformanceResourceTiming;
            this.recordResourceMetrics(resourceEntry);
          }
        });
      });

      // Paint timing
      this.createObserver('paint', (entries) => {
        entries.forEach((entry) => {
          this.recordMetricInternal({
            name: entry.name,
            value: entry.startTime,
            unit: 'ms',
            timestamp: Date.now()
          });
        });
      });

      // Largest Contentful Paint
      this.createObserver('largest-contentful-paint', (entries) => {
        const lastEntry = entries[entries.length - 1];
        if (lastEntry) {
          this.recordMetricInternal({
            name: 'largest-contentful-paint',
            value: lastEntry.startTime,
            unit: 'ms',
            timestamp: Date.now(),
            context: {
              element: (lastEntry as any).element?.tagName,
              url: (lastEntry as any).url
            }
          });
        }
      });

      // First Input Delay
      this.createObserver('first-input', (entries) => {
        const firstInput = entries[0];
        if (firstInput) {
          this.recordMetricInternal({
            name: 'first-input-delay',
            value: (firstInput as any).processingStart - firstInput.startTime,
            unit: 'ms',
            timestamp: Date.now(),
            context: {
              eventType: (firstInput as any).name
            }
          });
        }
      });

      // Cumulative Layout Shift
      this.createObserver('layout-shift', (entries) => {
        let clsValue = 0;
        entries.forEach((entry) => {
          if (!(entry as any).hadRecentInput) {
            clsValue += (entry as any).value;
          }
        });
        
        if (clsValue > 0) {
          this.recordMetricInternal({
            name: 'cumulative-layout-shift',
            value: clsValue,
            unit: 'score',
            timestamp: Date.now()
          });
        }
      });

    } catch (error) {
      logger.warn('performance', 'Failed to initialize performance observers', {
        error: (error as Error).message
      });
    }
  }

  // Create performance observer
  private createObserver(
    type: PerformanceEntryType,
    callback: (entries: PerformanceEntry[]) => void
  ): void {
    try {
      const observer = new PerformanceObserver((list) => {
        callback(list.getEntries());
      });
      
      observer.observe({ entryTypes: [type] });
      this.observers.set(type, observer);
    } catch (error) {
      logger.warn('performance', `Failed to create observer for ${type}`, {
        error: (error as Error).message
      });
    }
  }

  // Record navigation metrics
  private recordNavigationMetrics(entry: PerformanceNavigationTiming): void {
    const metrics = [
      { name: 'dns-lookup', value: entry.domainLookupEnd - entry.domainLookupStart },
      { name: 'tcp-connection', value: entry.connectEnd - entry.connectStart },
      { name: 'ssl-negotiation', value: entry.connectEnd - entry.secureConnectionStart },
      { name: 'request-response', value: entry.responseEnd - entry.requestStart },
      { name: 'dom-processing', value: entry.domComplete - entry.domContentLoadedEventStart },
      { name: 'page-load-time', value: entry.loadEventEnd - entry.fetchStart },
      { name: 'dom-content-loaded', value: entry.domContentLoadedEventEnd - entry.fetchStart },
      { name: 'time-to-interactive', value: entry.domInteractive - entry.fetchStart }
    ];

    metrics.forEach(metric => {
      if (metric.value >= 0) {
        this.recordMetricInternal({
          name: metric.name,
          value: metric.value,
          unit: 'ms',
          timestamp: Date.now(),
          context: {
            navigationType: entry.type,
            redirectCount: entry.redirectCount
          }
        });
      }
    });

    // Check thresholds
    const pageLoadTime = entry.loadEventEnd - entry.fetchStart;
    this.checkThreshold('pageLoadTime', pageLoadTime, 'Page load time');
  }

  // Record resource metrics
  private recordResourceMetrics(entry: PerformanceResourceTiming): void {
    const duration = entry.responseEnd - entry.startTime;
    const transferSize = (entry as any).transferSize || 0;
    
    this.recordMetricInternal({
      name: 'resource-load-time',
      value: duration,
      unit: 'ms',
      timestamp: Date.now(),
      context: {
        resourceType: this.getResourceType(entry.name),
        resourceUrl: entry.name,
        transferSize,
        cached: (entry as any).transferSize === 0
      }
    });

    // Track API calls specifically
    if (this.isApiCall(entry.name)) {
      this.checkThreshold('apiResponseTime', duration, 'API response time');
      
      analytics.trackEvent('api_performance', {
        url: entry.name,
        duration,
        transferSize
      });
    }
  }

  // Track initial metrics
  private trackInitialMetrics(): void {
    // Memory usage (if available)
    if ('memory' in performance) {
      const memory = (performance as any).memory;
      this.recordMetricInternal({
        name: 'memory-used',
        value: memory.usedJSHeapSize,
        unit: 'bytes',
        timestamp: Date.now(),
        context: {
          totalHeapSize: memory.totalJSHeapSize,
          heapSizeLimit: memory.jsHeapSizeLimit
        }
      });

      this.checkThreshold('memoryUsage', memory.usedJSHeapSize, 'Memory usage');
    }

    // Connection information
    if ('connection' in navigator) {
      const connection = (navigator as any).connection;
      this.recordMetricInternal({
        name: 'network-connection',
        value: connection.downlink || 0,
        unit: 'mbps',
        timestamp: Date.now(),
        context: {
          effectiveType: connection.effectiveType,
          rtt: connection.rtt,
          saveData: connection.saveData
        }
      });
    }
  }

  // Record a performance metric (public method)
  recordMetric(metric: PerformanceMetric): void {
    this.recordMetricInternal(metric);
  }

  // Record a performance metric (internal)
  private recordMetricInternal(metric: PerformanceMetric): void {
    const metricList = this.metrics.get(metric.name) || [];
    metricList.push(metric);
    
    // Keep only last 100 entries per metric
    if (metricList.length > 100) {
      metricList.shift();
    }
    
    this.metrics.set(metric.name, metricList);

    // Log performance metric
    logger.logPerformance(metric.name, metric.value, {
      unit: metric.unit,
      context: metric.context
    });

    // Send to analytics
    analytics.trackEvent('performance_metric', {
      metric_name: metric.name,
      value: metric.value,
      unit: metric.unit,
      ...metric.context
    });
  }

  // Check performance thresholds
  private checkThreshold(
    thresholdType: keyof PerformanceThresholds,
    value: number,
    description: string
  ): void {
    const threshold = this.thresholds[thresholdType];
    
    if (value > threshold.critical) {
      logger.error('performance', `${description} exceeded critical threshold`, {
        value,
        threshold: threshold.critical,
        severity: 'critical'
      });
      
      errorTracker.logError({
        message: `Performance critical: ${description}`,
        severity: ErrorSeverity.HIGH,
        category: ErrorCategory.PERFORMANCE,
        context: { value, threshold: threshold.critical }
      });
    } else if (value > threshold.warning) {
      logger.warn('performance', `${description} exceeded warning threshold`, {
        value,
        threshold: threshold.warning,
        severity: 'warning'
      });
    }
  }

  // Utility methods
  private getResourceType(url: string): string {
    if (url.includes('/api/')) return 'api';
    if (url.match(/\.(js|mjs)$/)) return 'script';
    if (url.match(/\.(css)$/)) return 'stylesheet';
    if (url.match(/\.(png|jpg|jpeg|gif|svg|webp)$/)) return 'image';
    if (url.match(/\.(woff|woff2|ttf|eot)$/)) return 'font';
    return 'other';
  }

  private isApiCall(url: string): boolean {
    return url.includes('/api/') || url.includes('supabase.co');
  }

  // Public methods
  
  // Mark performance timing
  mark(name: string): void {
    if (this.isEnabled) {
      performance.mark(name);
    }
  }

  // Measure performance between marks
  measure(name: string, startMark?: string, endMark?: string): number | null {
    if (!this.isEnabled) return null;

    try {
      performance.measure(name, startMark, endMark);
      const entries = performance.getEntriesByName(name, 'measure');
      const entry = entries[entries.length - 1];
      
      if (entry) {
        this.recordMetricInternal({
          name,
          value: entry.duration,
          unit: 'ms',
          timestamp: Date.now(),
          context: {
            startMark,
            endMark
          }
        });
        
        return entry.duration;
      }
    } catch (error) {
      logger.warn('performance', `Failed to measure ${name}`, {
        error: (error as Error).message
      });
    }
    
    return null;
  }

  // Time a function execution
  async timeFunction<T>(
    name: string,
    fn: () => Promise<T> | T,
    context?: Record<string, any>
  ): Promise<T> {
    const startTime = performance.now();
    
    try {
      const result = await fn();
      const duration = performance.now() - startTime;
      
      this.recordMetricInternal({
        name,
        value: duration,
        unit: 'ms',
        timestamp: Date.now(),
        context
      });
      
      return result;
    } catch (error) {
      const duration = performance.now() - startTime;
      
      this.recordMetricInternal({
        name: `${name}_error`,
        value: duration,
        unit: 'ms',
        timestamp: Date.now(),
        context: {
          ...context,
          error: (error as Error).message
        }
      });
      
      throw error;
    }
  }

  // Get metrics
  getMetrics(metricName?: string): PerformanceMetric[] {
    if (metricName) {
      return this.metrics.get(metricName) || [];
    }
    
    const allMetrics: PerformanceMetric[] = [];
    this.metrics.forEach(metrics => allMetrics.push(...metrics));
    return allMetrics.sort((a, b) => b.timestamp - a.timestamp);
  }

  // Get performance summary
  getPerformanceSummary(): Record<string, any> {
    const summary: Record<string, any> = {};
    
    this.metrics.forEach((metrics, name) => {
      if (metrics.length > 0) {
        const values = metrics.map(m => m.value);
        summary[name] = {
          count: values.length,
          avg: values.reduce((a, b) => a + b, 0) / values.length,
          min: Math.min(...values),
          max: Math.max(...values),
          latest: metrics[metrics.length - 1].value,
          unit: metrics[0].unit
        };
      }
    });
    
    return summary;
  }

  // Update thresholds
  updateThresholds(newThresholds: Partial<PerformanceThresholds>): void {
    this.thresholds = { ...this.thresholds, ...newThresholds };
  }

  // Clear metrics
  clearMetrics(metricName?: string): void {
    if (metricName) {
      this.metrics.delete(metricName);
    } else {
      this.metrics.clear();
    }
  }

  // Cleanup
  destroy(): void {
    this.observers.forEach(observer => observer.disconnect());
    this.observers.clear();
    this.metrics.clear();
  }
}

// Create singleton instance
export const performanceMonitor = new PerformanceMonitoringService();

// Export for testing
export { PerformanceMonitoringService };