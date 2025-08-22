// API Response Caching with TTL and invalidation strategies

interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
  ttl: number; // Time to live in milliseconds
  key: string;
  tags: string[]; // For cache invalidation by tags
}

interface CacheOptions {
  ttl?: number; // Default 5 minutes
  tags?: string[];
  forceRefresh?: boolean;
}

class ApiCache {
  private cache = new Map<string, CacheEntry>();
  private readonly DEFAULT_TTL = 5 * 60 * 1000; // 5 minutes
  private readonly MAX_CACHE_SIZE = 100;
  private cleanupInterval: NodeJS.Timeout;

  constructor() {
    // Clean up expired entries every minute
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 60 * 1000);
  }

  /**
   * Get cached data or execute function if not cached/expired
   */
  async get<T>(
    key: string,
    fetchFn: () => Promise<T>,
    options: CacheOptions = {}
  ): Promise<T> {
    const { ttl = this.DEFAULT_TTL, tags = [], forceRefresh = false } = options;

    // Check if we should force refresh
    if (forceRefresh) {
      return this.set(key, await fetchFn(), { ttl, tags });
    }

    // Check if data exists and is not expired
    const cached = this.cache.get(key);
    if (cached && !this.isExpired(cached)) {
      console.log(`Cache hit for key: ${key}`);
      return cached.data;
    }

    // Cache miss or expired - fetch new data
    console.log(`Cache miss for key: ${key}`);
    const data = await fetchFn();
    return this.set(key, data, { ttl, tags });
  }

  /**
   * Set data in cache
   */
  private set<T>(key: string, data: T, options: CacheOptions = {}): T {
    const { ttl = this.DEFAULT_TTL, tags = [] } = options;

    // Ensure cache doesn't exceed max size
    if (this.cache.size >= this.MAX_CACHE_SIZE) {
      this.evictOldest();
    }

    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl,
      key,
      tags
    });

    return data;
  }

  /**
   * Check if cache entry is expired
   */
  private isExpired(entry: CacheEntry): boolean {
    return Date.now() - entry.timestamp > entry.ttl;
  }

  /**
   * Invalidate cache by key
   */
  invalidate(key: string): boolean {
    return this.cache.delete(key);
  }

  /**
   * Invalidate cache by tags
   */
  invalidateByTags(tags: string[]): number {
    let invalidated = 0;
    
    for (const [key, entry] of this.cache.entries()) {
      if (entry.tags.some(tag => tags.includes(tag))) {
        this.cache.delete(key);
        invalidated++;
      }
    }

    console.log(`Invalidated ${invalidated} cache entries by tags:`, tags);
    return invalidated;
  }

  /**
   * Clear all cache
   */
  clear(): void {
    this.cache.clear();
    console.log('Cache cleared');
  }

  /**
   * Clean up expired entries
   */
  private cleanup(): void {
    let cleaned = 0;
    
    for (const [key, entry] of this.cache.entries()) {
      if (this.isExpired(entry)) {
        this.cache.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      console.log(`Cleaned up ${cleaned} expired cache entries`);
    }
  }

  /**
   * Evict oldest entry when cache is full
   */
  private evictOldest(): void {
    let oldestKey = '';
    let oldestTimestamp = Date.now();

    for (const [key, entry] of this.cache.entries()) {
      if (entry.timestamp < oldestTimestamp) {
        oldestTimestamp = entry.timestamp;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
      console.log(`Evicted oldest cache entry: ${oldestKey}`);
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): {
    size: number;
    maxSize: number;
    hitRate: number;
    entries: Array<{ key: string; age: number; ttl: number; tags: string[] }>;
  } {
    const entries = Array.from(this.cache.values()).map(entry => ({
      key: entry.key,
      age: Date.now() - entry.timestamp,
      ttl: entry.ttl,
      tags: entry.tags
    }));

    return {
      size: this.cache.size,
      maxSize: this.MAX_CACHE_SIZE,
      hitRate: 0, // Would need to track hits/misses for accurate calculation
      entries
    };
  }

  /**
   * Destroy cache and cleanup
   */
  destroy(): void {
    clearInterval(this.cleanupInterval);
    this.cache.clear();
  }
}

// Create singleton instance
const apiCache = new ApiCache();

/**
 * Cached API query functions with different TTL strategies
 */
export const cachedQueries = {
  /**
   * Cache journal entries (short TTL - data changes frequently)
   */
  getJournalEntries: (userId: string, limit: number = 10) => {
    const key = `journal-entries-${userId}-${limit}`;
    return apiCache.get(
      key,
      async () => {
        const { batchedQueries } = await import('./queryBatcher');
        return batchedQueries.getJournalEntries(userId, limit);
      },
      { ttl: 2 * 60 * 1000, tags: ['journal', `user-${userId}`] } // 2 minutes
    );
  },

  /**
   * Cache mood trends (medium TTL - analytics data)
   */
  getMoodTrends: (userId: string, daysBack: number = 30) => {
    const key = `mood-trends-${userId}-${daysBack}`;
    return apiCache.get(
      key,
      async () => {
        const { batchedQueries } = await import('./queryBatcher');
        return batchedQueries.getMoodTrends(userId, daysBack);
      },
      { ttl: 10 * 60 * 1000, tags: ['analytics', `user-${userId}`] } // 10 minutes
    );
  },

  /**
   * Cache topic frequency (medium TTL - analytics data)
   */
  getTopicFrequency: (userId: string, daysBack: number = 30) => {
    const key = `topic-frequency-${userId}-${daysBack}`;
    return apiCache.get(
      key,
      async () => {
        const { batchedQueries } = await import('./queryBatcher');
        return batchedQueries.getTopicFrequency(userId, daysBack);
      },
      { ttl: 10 * 60 * 1000, tags: ['analytics', 'topics', `user-${userId}`] } // 10 minutes
    );
  },

  /**
   * Cache weekly summary (long TTL - historical data)
   */
  getWeeklySummary: (userId: string, weeksBack: number = 4) => {
    const key = `weekly-summary-${userId}-${weeksBack}`;
    return apiCache.get(
      key,
      async () => {
        const { batchedQueries } = await import('./queryBatcher');
        return batchedQueries.getWeeklySummary(userId, weeksBack);
      },
      { ttl: 30 * 60 * 1000, tags: ['analytics', `user-${userId}`] } // 30 minutes
    );
  },

  /**
   * Cache all topics (long TTL - rarely changes)
   */
  getAllTopics: () => {
    const key = 'all-topics';
    return apiCache.get(
      key,
      async () => {
        const { batchedQueries } = await import('./queryBatcher');
        return batchedQueries.getAllTopics();
      },
      { ttl: 60 * 60 * 1000, tags: ['topics'] } // 1 hour
    );
  },

  /**
   * Cache user analytics (medium TTL)
   */
  getUserAnalytics: (userId: string) => {
    const key = `user-analytics-${userId}`;
    return apiCache.get(
      key,
      async () => {
        const { batchedQueries } = await import('./queryBatcher');
        return batchedQueries.getUserAnalytics(userId);
      },
      { ttl: 15 * 60 * 1000, tags: ['analytics', `user-${userId}`] } // 15 minutes
    );
  }
};

/**
 * Cache invalidation helpers
 */
export const cacheInvalidation = {
  /**
   * Invalidate all user-specific cache
   */
  invalidateUser: (userId: string) => {
    return apiCache.invalidateByTags([`user-${userId}`]);
  },

  /**
   * Invalidate journal-related cache
   */
  invalidateJournal: (userId: string) => {
    return apiCache.invalidateByTags(['journal', `user-${userId}`]);
  },

  /**
   * Invalidate analytics cache
   */
  invalidateAnalytics: (userId: string) => {
    return apiCache.invalidateByTags(['analytics', `user-${userId}`]);
  },

  /**
   * Invalidate topics cache
   */
  invalidateTopics: () => {
    return apiCache.invalidateByTags(['topics']);
  },

  /**
   * Clear all cache
   */
  clearAll: () => {
    apiCache.clear();
  }
};

/**
 * React hook for using cached queries
 */
export const useCachedQueries = () => {
  return {
    ...cachedQueries,
    invalidate: cacheInvalidation,
    getStats: () => apiCache.getStats()
  };
};

export default apiCache;