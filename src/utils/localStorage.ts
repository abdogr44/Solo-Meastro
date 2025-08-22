// Optimized Local Storage with compression, TTL, and memory management

interface StorageItem<T = any> {
  data: T;
  timestamp: number;
  ttl?: number; // Time to live in milliseconds
  compressed?: boolean;
}

interface StorageOptions {
  ttl?: number;
  compress?: boolean;
  serialize?: boolean;
}

class OptimizedLocalStorage {
  private readonly PREFIX = 'journal_app_';
  private readonly MAX_STORAGE_SIZE = 5 * 1024 * 1024; // 5MB limit
  private readonly CLEANUP_INTERVAL = 60 * 60 * 1000; // 1 hour
  private cleanupTimer: NodeJS.Timeout;

  constructor() {
    // Schedule periodic cleanup
    this.cleanupTimer = setInterval(() => {
      this.cleanup();
    }, this.CLEANUP_INTERVAL);

    // Initial cleanup on startup
    this.cleanup();
  }

  /**
   * Set item in localStorage with optional compression and TTL
   */
  setItem<T>(
    key: string,
    value: T,
    options: StorageOptions = {}
  ): boolean {
    try {
      const { ttl, compress = false, serialize = true } = options;
      const fullKey = this.PREFIX + key;

      let data = serialize ? JSON.stringify(value) : value as string;
      
      // Compress data if requested and data is large enough
      if (compress && data.length > 1000) {
        data = this.compress(data);
      }

      const item: StorageItem = {
        data: compress && data.length > 1000 ? data : value,
        timestamp: Date.now(),
        ttl,
        compressed: compress && data.length > 1000
      };

      const serializedItem = JSON.stringify(item);
      
      // Check storage size before setting
      if (this.getStorageSize() + serializedItem.length > this.MAX_STORAGE_SIZE) {
        this.freeUpSpace(serializedItem.length);
      }

      localStorage.setItem(fullKey, serializedItem);
      return true;
    } catch (error) {
      console.error('Failed to set localStorage item:', error);
      return false;
    }
  }

  /**
   * Get item from localStorage with automatic decompression and TTL check
   */
  getItem<T>(key: string, defaultValue?: T): T | null {
    try {
      const fullKey = this.PREFIX + key;
      const serializedItem = localStorage.getItem(fullKey);
      
      if (!serializedItem) {
        return defaultValue ?? null;
      }

      const item: StorageItem<T> = JSON.parse(serializedItem);
      
      // Check if item has expired
      if (item.ttl && Date.now() - item.timestamp > item.ttl) {
        this.removeItem(key);
        return defaultValue ?? null;
      }

      // Decompress if needed
      if (item.compressed && typeof item.data === 'string') {
        const decompressed = this.decompress(item.data);
        return JSON.parse(decompressed);
      }

      return item.data;
    } catch (error) {
      console.error('Failed to get localStorage item:', error);
      return defaultValue ?? null;
    }
  }

  /**
   * Remove item from localStorage
   */
  removeItem(key: string): boolean {
    try {
      const fullKey = this.PREFIX + key;
      localStorage.removeItem(fullKey);
      return true;
    } catch (error) {
      console.error('Failed to remove localStorage item:', error);
      return false;
    }
  }

  /**
   * Check if item exists and is not expired
   */
  hasItem(key: string): boolean {
    const item = this.getItem(key);
    return item !== null;
  }

  /**
   * Get all keys with our prefix
   */
  getKeys(): string[] {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(this.PREFIX)) {
        keys.push(key.substring(this.PREFIX.length));
      }
    }
    return keys;
  }

  /**
   * Clear all items with our prefix
   */
  clear(): void {
    const keys = this.getKeys();
    keys.forEach(key => this.removeItem(key));
  }

  /**
   * Get current storage size in bytes
   */
  getStorageSize(): number {
    let size = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(this.PREFIX)) {
        const value = localStorage.getItem(key);
        if (value) {
          size += key.length + value.length;
        }
      }
    }
    return size;
  }

  /**
   * Get storage statistics
   */
  getStats(): {
    totalItems: number;
    totalSize: number;
    maxSize: number;
    utilizationPercent: number;
    expiredItems: number;
  } {
    const keys = this.getKeys();
    let expiredItems = 0;
    
    keys.forEach(key => {
      try {
        const fullKey = this.PREFIX + key;
        const serializedItem = localStorage.getItem(fullKey);
        if (serializedItem) {
          const item: StorageItem = JSON.parse(serializedItem);
          if (item.ttl && Date.now() - item.timestamp > item.ttl) {
            expiredItems++;
          }
        }
      } catch (error) {
        // Ignore parsing errors
      }
    });

    const totalSize = this.getStorageSize();
    
    return {
      totalItems: keys.length,
      totalSize,
      maxSize: this.MAX_STORAGE_SIZE,
      utilizationPercent: (totalSize / this.MAX_STORAGE_SIZE) * 100,
      expiredItems
    };
  }

  /**
   * Clean up expired items
   */
  cleanup(): void {
    const keys = this.getKeys();
    let cleaned = 0;

    keys.forEach(key => {
      try {
        const fullKey = this.PREFIX + key;
        const serializedItem = localStorage.getItem(fullKey);
        if (serializedItem) {
          const item: StorageItem = JSON.parse(serializedItem);
          if (item.ttl && Date.now() - item.timestamp > item.ttl) {
            localStorage.removeItem(fullKey);
            cleaned++;
          }
        }
      } catch (error) {
        // Remove corrupted items
        localStorage.removeItem(this.PREFIX + key);
        cleaned++;
      }
    });

    if (cleaned > 0) {
      console.log(`Cleaned up ${cleaned} expired/corrupted localStorage items`);
    }
  }

  /**
   * Free up space by removing oldest items
   */
  private freeUpSpace(requiredSpace: number): void {
    const keys = this.getKeys();
    const items: Array<{ key: string; timestamp: number; size: number }> = [];

    // Get all items with their timestamps and sizes
    keys.forEach(key => {
      try {
        const fullKey = this.PREFIX + key;
        const serializedItem = localStorage.getItem(fullKey);
        if (serializedItem) {
          const item: StorageItem = JSON.parse(serializedItem);
          items.push({
            key,
            timestamp: item.timestamp,
            size: fullKey.length + serializedItem.length
          });
        }
      } catch (error) {
        // Remove corrupted items
        this.removeItem(key);
      }
    });

    // Sort by timestamp (oldest first)
    items.sort((a, b) => a.timestamp - b.timestamp);

    // Remove oldest items until we have enough space
    let freedSpace = 0;
    for (const item of items) {
      if (freedSpace >= requiredSpace) break;
      
      this.removeItem(item.key);
      freedSpace += item.size;
    }

    console.log(`Freed up ${freedSpace} bytes of localStorage space`);
  }

  /**
   * Simple compression using run-length encoding for repeated patterns
   */
  private compress(data: string): string {
    // Simple compression - replace repeated characters
    return data.replace(/(.)\1{2,}/g, (match, char) => {
      return `${char}${match.length}`;
    });
  }

  /**
   * Decompress run-length encoded data
   */
  private decompress(data: string): string {
    // Simple decompression - expand compressed patterns
    return data.replace(/(.)([0-9]+)/g, (match, char, count) => {
      return char.repeat(parseInt(count, 10));
    });
  }

  /**
   * Destroy and cleanup
   */
  destroy(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
  }
}

// Create singleton instance
const optimizedStorage = new OptimizedLocalStorage();

/**
 * High-level storage functions for common use cases
 */
export const storage = {
  /**
   * Store user preferences with long TTL
   */
  setUserPreferences: (userId: string, preferences: any) => {
    return optimizedStorage.setItem(
      `user_preferences_${userId}`,
      preferences,
      { ttl: 7 * 24 * 60 * 60 * 1000 } // 7 days
    );
  },

  /**
   * Get user preferences
   */
  getUserPreferences: (userId: string, defaultPreferences: any = {}) => {
    return optimizedStorage.getItem(
      `user_preferences_${userId}`,
      defaultPreferences
    );
  },

  /**
   * Store draft journal entry with short TTL
   */
  setDraftEntry: (userId: string, draft: any) => {
    return optimizedStorage.setItem(
      `draft_entry_${userId}`,
      draft,
      { ttl: 24 * 60 * 60 * 1000, compress: true } // 24 hours, compressed
    );
  },

  /**
   * Get draft journal entry
   */
  getDraftEntry: (userId: string) => {
    return optimizedStorage.getItem(`draft_entry_${userId}`);
  },

  /**
   * Store recent searches with medium TTL
   */
  setRecentSearches: (userId: string, searches: string[]) => {
    return optimizedStorage.setItem(
      `recent_searches_${userId}`,
      searches.slice(0, 10), // Keep only last 10 searches
      { ttl: 3 * 24 * 60 * 60 * 1000 } // 3 days
    );
  },

  /**
   * Get recent searches
   */
  getRecentSearches: (userId: string): string[] => {
    return optimizedStorage.getItem(`recent_searches_${userId}`, []);
  },

  /**
   * Store app settings with very long TTL
   */
  setAppSettings: (settings: any) => {
    return optimizedStorage.setItem(
      'app_settings',
      settings,
      { ttl: 30 * 24 * 60 * 60 * 1000 } // 30 days
    );
  },

  /**
   * Get app settings
   */
  getAppSettings: (defaultSettings: any = {}) => {
    return optimizedStorage.getItem('app_settings', defaultSettings);
  },

  /**
   * Store cached data with custom TTL
   */
  setCachedData: (key: string, data: any, ttlMinutes: number = 60) => {
    return optimizedStorage.setItem(
      `cached_${key}`,
      data,
      { ttl: ttlMinutes * 60 * 1000, compress: true }
    );
  },

  /**
   * Get cached data
   */
  getCachedData: (key: string, defaultValue: any = null) => {
    return optimizedStorage.getItem(`cached_${key}`, defaultValue);
  },

  /**
   * Clear all user-specific data
   */
  clearUserData: (userId: string) => {
    const keys = optimizedStorage.getKeys();
    keys.forEach(key => {
      if (key.includes(userId)) {
        optimizedStorage.removeItem(key);
      }
    });
  },

  /**
   * Get storage statistics
   */
  getStats: () => optimizedStorage.getStats(),

  /**
   * Manual cleanup
   */
  cleanup: () => optimizedStorage.cleanup(),

  /**
   * Clear all storage
   */
  clearAll: () => optimizedStorage.clear()
};

/**
 * React hook for using optimized storage
 */
export const useOptimizedStorage = () => {
  return storage;
};

export default optimizedStorage;