interface PerformanceMetric {
  name: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  metadata?: Record<string, any>;
}

class PerformanceMonitor {
  private metrics: Map<string, PerformanceMetric> = new Map();
  private cache: Map<string, { data: any; timestamp: number; ttl: number }> = new Map();
  private readonly DEFAULT_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  /**
   * Start measuring performance for an operation
   */
  startMeasure(name: string, metadata?: Record<string, any>): void {
    this.metrics.set(name, {
      name,
      startTime: performance.now(),
      metadata
    });
  }

  /**
   * End measuring performance for an operation
   */
  endMeasure(name: string): number | null {
    const metric = this.metrics.get(name);
    if (!metric) {
      console.warn(`Performance metric '${name}' not found`);
      return null;
    }

    const endTime = performance.now();
    const duration = endTime - metric.startTime;
    
    metric.endTime = endTime;
    metric.duration = duration;

    // Log slow operations (> 1 second)
    if (duration > 1000) {
      console.warn(`Slow operation detected: ${name} took ${duration.toFixed(2)}ms`, metric.metadata);
    }

    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.log(`⚡ ${name}: ${duration.toFixed(2)}ms`, metric.metadata);
    }

    return duration;
  }

  /**
   * Measure an async operation
   */
  async measureAsync<T>(name: string, operation: () => Promise<T>, metadata?: Record<string, any>): Promise<T> {
    this.startMeasure(name, metadata);
    try {
      const result = await operation();
      this.endMeasure(name);
      return result;
    } catch (error) {
      this.endMeasure(name);
      throw error;
    }
  }

  /**
   * Get performance metrics
   */
  getMetrics(): PerformanceMetric[] {
    return Array.from(this.metrics.values()).filter(m => m.duration !== undefined);
  }

  /**
   * Get average duration for a metric name
   */
  getAverageDuration(name: string): number | null {
    const metrics = this.getMetrics().filter(m => m.name === name);
    if (metrics.length === 0) return null;
    
    const total = metrics.reduce((sum, m) => sum + (m.duration || 0), 0);
    return total / metrics.length;
  }

  /**
   * Clear old metrics (keep last 100)
   */
  clearOldMetrics(): void {
    const metrics = this.getMetrics();
    if (metrics.length > 100) {
      const toKeep = metrics.slice(-100);
      this.metrics.clear();
      toKeep.forEach(m => this.metrics.set(`${m.name}-${Date.now()}`, m));
    }
  }

  /**
   * Cache data with TTL
   */
  setCache(key: string, data: any, ttl: number = this.DEFAULT_CACHE_TTL): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl
    });
  }

  /**
   * Get cached data
   */
  getCache(key: string): any | null {
    const cached = this.cache.get(key);
    if (!cached) return null;

    const now = Date.now();
    if (now - cached.timestamp > cached.ttl) {
      this.cache.delete(key);
      return null;
    }

    return cached.data;
  }

  /**
   * Clear expired cache entries
   */
  clearExpiredCache(): void {
    const now = Date.now();
    for (const [key, cached] of this.cache.entries()) {
      if (now - cached.timestamp > cached.ttl) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Clear all cache entries
   */
  clearCache(): void {
    this.cache.clear();
    console.log('🗑️ All cache cleared');
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): { size: number; hitRate: number } {
    return {
      size: this.cache.size,
      hitRate: 0 // Would need to track hits/misses for accurate rate
    };
  }

  /**
   * Cached query wrapper
   */
  async cachedQuery<T>(
    key: string,
    queryFn: () => Promise<T>,
    ttl: number = this.DEFAULT_CACHE_TTL
  ): Promise<T> {
    // Check cache first
    const cached = this.getCache(key);
    if (cached) {
      console.log(`🎯 Cache hit: ${key}`);
      return cached;
    }

    // Execute query with performance monitoring
    console.log(`🔄 Cache miss: ${key}`);
    const result = await this.measureAsync(`query-${key}`, queryFn, { cached: false });
    
    // Cache the result
    this.setCache(key, result, ttl);
    
    return result;
  }

  /**
   * Invalidate cache by pattern
   */
  invalidateCache(pattern: string): void {
    const regex = new RegExp(pattern);
    for (const key of this.cache.keys()) {
      if (regex.test(key)) {
        this.cache.delete(key);
        console.log(`🗑️ Cache invalidated: ${key}`);
      }
    }
  }

  /**
   * Get performance summary
   */
  getPerformanceSummary(): {
    totalOperations: number;
    averageResponseTime: number;
    slowOperations: PerformanceMetric[];
    cacheStats: { size: number; hitRate: number };
  } {
    const metrics = this.getMetrics();
    const totalDuration = metrics.reduce((sum, m) => sum + (m.duration || 0), 0);
    const slowOperations = metrics.filter(m => (m.duration || 0) > 1000);

    return {
      totalOperations: metrics.length,
      averageResponseTime: metrics.length > 0 ? totalDuration / metrics.length : 0,
      slowOperations,
      cacheStats: this.getCacheStats()
    };
  }
}

// Create singleton instance
const performanceMonitor = new PerformanceMonitor();

// Auto-cleanup every 5 minutes
setInterval(() => {
  performanceMonitor.clearOldMetrics();
  performanceMonitor.clearExpiredCache();
}, 5 * 60 * 1000);

export default performanceMonitor;

// Export utility functions
export const {
  startMeasure,
  endMeasure,
  measureAsync,
  getMetrics,
  getAverageDuration,
  setCache,
  getCache,
  cachedQuery,
  invalidateCache,
  getPerformanceSummary
} = performanceMonitor;