import { supabase } from '../lib/supabase';

interface BatchQuery {
  id: string;
  query: () => Promise<any>;
  resolve: (value: any) => void;
  reject: (error: any) => void;
}

class QueryBatcher {
  private batchQueue: BatchQuery[] = [];
  private batchTimeout: NodeJS.Timeout | null = null;
  private readonly BATCH_SIZE = 10;
  private readonly BATCH_DELAY = 50; // 50ms delay to collect queries

  /**
   * Add a query to the batch queue
   */
  addToBatch<T>(id: string, queryFn: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      // Check if query with same ID already exists
      const existingQuery = this.batchQueue.find(q => q.id === id);
      if (existingQuery) {
        // Return the existing promise
        return existingQuery.query().then(resolve).catch(reject);
      }

      this.batchQueue.push({
        id,
        query: queryFn,
        resolve,
        reject
      });

      // Process batch if it reaches the size limit
      if (this.batchQueue.length >= this.BATCH_SIZE) {
        this.processBatch();
      } else {
        // Set timeout to process batch after delay
        if (this.batchTimeout) {
          clearTimeout(this.batchTimeout);
        }
        this.batchTimeout = setTimeout(() => {
          this.processBatch();
        }, this.BATCH_DELAY);
      }
    });
  }

  /**
   * Process the current batch of queries
   */
  private async processBatch() {
    if (this.batchQueue.length === 0) return;

    const currentBatch = [...this.batchQueue];
    this.batchQueue = [];
    
    if (this.batchTimeout) {
      clearTimeout(this.batchTimeout);
      this.batchTimeout = null;
    }

    // Execute all queries in parallel
    const results = await Promise.allSettled(
      currentBatch.map(async (batchQuery) => {
        try {
          const result = await batchQuery.query();
          batchQuery.resolve(result);
          return { id: batchQuery.id, result, status: 'fulfilled' };
        } catch (error) {
          batchQuery.reject(error);
          return { id: batchQuery.id, error, status: 'rejected' };
        }
      })
    );

    // Log batch execution for monitoring
    console.log(`Executed batch of ${currentBatch.length} queries:`, {
      fulfilled: results.filter(r => r.status === 'fulfilled').length,
      rejected: results.filter(r => r.status === 'rejected').length
    });
  }

  /**
   * Force process any pending queries
   */
  flush(): Promise<void> {
    return new Promise((resolve) => {
      if (this.batchQueue.length === 0) {
        resolve();
        return;
      }

      // Process remaining queries
      this.processBatch().then(() => resolve());
    });
  }
}

// Create singleton instance
const queryBatcher = new QueryBatcher();

/**
 * Optimized query functions using batching
 */
export const batchedQueries = {
  /**
   * Get journal entries with batching
   */
  getJournalEntries: (userId: string, limit: number = 10) => {
    const queryId = `journal-entries-${userId}-${limit}`;
    return queryBatcher.addToBatch(queryId, async () => {
      const { data, error } = await supabase
        .from('journal_entries')
        .select(`
          *,
          journal_entry_topics(
            topics(
              id,
              name,
              color
            )
          )
        `)
        .eq('user_id', userId)
        .order('entry_date', { ascending: false })
        .limit(limit);

      if (error) throw error;
      return data;
    });
  },

  /**
   * Get mood trends with batching
   */
  getMoodTrends: (userId: string, daysBack: number = 30) => {
    const queryId = `mood-trends-${userId}-${daysBack}`;
    return queryBatcher.addToBatch(queryId, async () => {
      const { data, error } = await supabase
        .rpc('get_mood_trends', {
          p_user_id: userId,
          p_days_back: daysBack
        });

      if (error) throw error;
      return data;
    });
  },

  /**
   * Get topic frequency with batching
   */
  getTopicFrequency: (userId: string, daysBack: number = 30) => {
    const queryId = `topic-frequency-${userId}-${daysBack}`;
    return queryBatcher.addToBatch(queryId, async () => {
      const { data, error } = await supabase
        .rpc('get_topic_frequency', {
          p_user_id: userId,
          p_days_back: daysBack
        });

      if (error) throw error;
      return data;
    });
  },

  /**
   * Get weekly summary with batching
   */
  getWeeklySummary: (userId: string, weeksBack: number = 4) => {
    const queryId = `weekly-summary-${userId}-${weeksBack}`;
    return queryBatcher.addToBatch(queryId, async () => {
      const { data, error } = await supabase
        .rpc('get_weekly_summary', {
          p_user_id: userId,
          p_weeks_back: weeksBack
        });

      if (error) throw error;
      return data;
    });
  },

  /**
   * Get user analytics summary with batching
   */
  getUserAnalytics: (userId: string) => {
    const queryId = `user-analytics-${userId}`;
    return queryBatcher.addToBatch(queryId, async () => {
      const { data, error } = await supabase
        .from('user_analytics_summary')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (error) throw error;
      return data;
    });
  },

  /**
   * Get all topics with batching
   */
  getAllTopics: () => {
    const queryId = 'all-topics';
    return queryBatcher.addToBatch(queryId, async () => {
      const { data, error } = await supabase
        .from('topics')
        .select('*')
        .order('name');

      if (error) throw error;
      return data;
    });
  },

  /**
   * Batch multiple operations together
   */
  batchMultiple: async (operations: Array<() => Promise<any>>) => {
    const results = await Promise.allSettled(operations.map(op => op()));
    return results.map((result, index) => ({
      index,
      status: result.status,
      data: result.status === 'fulfilled' ? result.value : null,
      error: result.status === 'rejected' ? result.reason : null
    }));
  }
};

/**
 * Hook for React components to use batched queries
 */
export const useBatchedQueries = () => {
  return {
    ...batchedQueries,
    flush: () => queryBatcher.flush()
  };
};

export default queryBatcher;