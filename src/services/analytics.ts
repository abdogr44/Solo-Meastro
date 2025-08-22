/**
 * User Analytics Service
 * Personal Journal MVP - Track user engagement and feature usage
 */

import { supabase } from './supabase';
import { errorTracker } from './errorTracking';

export type AnalyticsEvent = 
  | 'page_view'
  | 'page_load_time'
  | 'user_login'
  | 'user_logout'
  | 'user_signup'
  | 'journal_entry_created'
  | 'journal_entry_updated'
  | 'journal_entry_deleted'
  | 'voice_recording_started'
  | 'voice_recording_completed'
  | 'voice_transcription_completed'
  | 'search_performed'
  | 'export_initiated'
  | 'settings_updated'
  | 'feature_used'
  | 'error_occurred'
  | 'performance_measured'
  | 'api_performance'
  | 'performance_metric'
  | 'user_click'
  | 'form_submit'
  | 'search'
  | 'feature_usage'
  | 'navigation'
  | 'component_lifetime'
  | 'component_warning'
  | 'api_success'
  | 'api_error'
  | 'session_start';

// Analytics event data interface
interface AnalyticsEventData {
  event_name: AnalyticsEvent;
  event_data?: Record<string, any>;
  session_id?: string;
  page_url?: string;
  user_agent?: string;
}

// User session interface
interface UserSession {
  sessionId: string;
  startTime: number;
  lastActivity: number;
  pageViews: number;
  events: AnalyticsEvent[];
}

class AnalyticsService {
  private session: UserSession;
  private isEnabled: boolean;
  private batchSize = 10;
  private batchTimeout = 5000; // 5 seconds
  private eventQueue: AnalyticsEventData[] = [];
  private batchTimer: NodeJS.Timeout | null = null;
  
  initialize(): void {
    this.trackEvent('session_start', { timestamp: Date.now() });
  }
  
  private startFlushTimer(): void {
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
    }
    this.batchTimer = setTimeout(() => this.processBatch(), this.batchTimeout);
  }

  constructor() {
    this.session = this.initializeSession();
    this.isEnabled = this.checkAnalyticsConsent();
    this.setupSessionTracking();
    this.setupPerformanceTracking();
  }

  private initializeSession(): UserSession {
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    return {
      sessionId,
      startTime: Date.now(),
      lastActivity: Date.now(),
      pageViews: 0,
      events: []
    };
  }

  private checkAnalyticsConsent(): boolean {
    // Check if user has consented to analytics
    const consent = localStorage.getItem('analytics_consent');
    return consent === 'true';
  }

  private setupSessionTracking(): void {
    // Track page visibility changes
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.trackEvent('page_view', {
          action: 'page_hidden',
          duration: Date.now() - this.session.lastActivity
        });
      } else {
        this.session.lastActivity = Date.now();
        this.trackEvent('page_view', {
          action: 'page_visible'
        });
      }
    });

    // Track session end on beforeunload
    window.addEventListener('beforeunload', () => {
      this.endSession();
    });

    // Update last activity on user interactions
    ['click', 'keypress', 'scroll', 'mousemove'].forEach(event => {
      document.addEventListener(event, () => {
        this.session.lastActivity = Date.now();
      }, { passive: true });
    });
  }

  private setupPerformanceTracking(): void {
    // Track page load performance
    window.addEventListener('load', () => {
      setTimeout(() => {
        const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
        if (navigation) {
          this.trackEvent('page_load_time', {
            loadTime: navigation.loadEventEnd - navigation.loadEventStart,
            domContentLoaded: navigation.domContentLoadedEventEnd - navigation.domContentLoadedEventStart,
            firstPaint: this.getFirstPaint(),
            url: window.location.href
          });
        }
      }, 0);
    });
  }

  private getFirstPaint(): number {
    const paintEntries = performance.getEntriesByType('paint');
    const firstPaint = paintEntries.find(entry => entry.name === 'first-paint');
    return firstPaint ? firstPaint.startTime : 0;
  }

  // Main tracking method
  async trackEvent(event: AnalyticsEvent, data: Record<string, any> = {}): Promise<void> {
    if (!this.isEnabled) return;

    try {
      const eventData: AnalyticsEventData = {
        event_name: event,
        event_data: {
          ...data,
          timestamp: new Date().toISOString(),
          sessionDuration: Date.now() - this.session.startTime,
          pageViews: this.session.pageViews
        },
        session_id: this.session.sessionId,
        page_url: window.location.href,
        user_agent: navigator.userAgent
      };

      // Add to session events
      this.session.events.push(event);

      // Add to batch queue
      this.eventQueue.push(eventData);

      // Process batch if needed
      if (this.eventQueue.length >= this.batchSize) {
        await this.processBatch();
      } else if (!this.batchTimer) {
        this.batchTimer = setTimeout(() => this.processBatch(), this.batchTimeout);
      }

    } catch (error) {
      errorTracker.logError({
        message: `Failed to track analytics event: ${event}`,
        stack: (error as Error).stack,
        severity: 'medium' as any,
        category: 'unknown' as any,
        context: {
          event,
          data,
          sessionId: this.session.sessionId,
          timestamp: new Date().toISOString()
        }
      });
    }
  }

  // Process batch of events
  private async processBatch(): Promise<void> {
    if (this.eventQueue.length === 0) return;

    const batch = [...this.eventQueue];
    this.eventQueue = [];

    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }

    try {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();

      // Prepare batch data
      const batchData = batch.map(event => ({
        user_id: user?.id || null,
        event_name: event.event_name,
        event_data: event.event_data || {},
        session_id: event.session_id,
        page_url: event.page_url,
        user_agent: event.user_agent
      }));

      // Insert batch to Supabase
      const { error } = await supabase
        .from('user_analytics')
        .insert(batchData);

      if (error) {
        throw error;
      }

    } catch (error) {
      // Re-queue failed events
      this.eventQueue.unshift(...batch);
      
      errorTracker.logError({
        message: `Failed to process analytics batch: ${(error as Error).message}`,
        stack: (error as Error).stack,
        severity: 'medium' as any,
        category: 'database' as any,
        context: {
          batchSize: batch.length,
          sessionId: this.session.sessionId,
          timestamp: new Date().toISOString()
        }
      });
    }
  }

  // Track page view
  trackPageView(page: string, additionalData: Record<string, any> = {}): void {
    this.session.pageViews++;
    this.trackEvent('page_view', {
      page,
      referrer: document.referrer,
      ...additionalData
    });
  }

  // Track user action
  trackUserAction(action: string, element?: string, additionalData: Record<string, any> = {}): void {
    this.trackEvent('user_click', {
      action,
      element,
      ...additionalData
    });
  }

  // Track form submission
  trackFormSubmit(formName: string, success: boolean, additionalData: Record<string, any> = {}): void {
    this.trackEvent('form_submit', {
      formName,
      success,
      ...additionalData
    });
  }

  // Track search
  trackSearch(query: string, results: number, additionalData: Record<string, any> = {}): void {
    this.trackEvent('search', {
      query: query.length > 100 ? query.substring(0, 100) + '...' : query, // Truncate long queries
      results,
      ...additionalData
    });
  }

  // Track feature usage
  trackFeatureUsage(feature: string, action: string, additionalData: Record<string, any> = {}): void {
    this.trackEvent('feature_usage', {
      feature,
      action,
      ...additionalData
    });
  }

  // Track API performance
  trackApiPerformance(endpoint: string, method: string, duration: number, status: number): void {
    this.trackEvent('api_performance', {
      endpoint,
      method,
      duration,
      status,
      success: status >= 200 && status < 300
    });
  }

  // End current session
  private endSession(): void {
    const sessionDuration = Date.now() - this.session.startTime;
    
    this.trackEvent('user_logout', {
      sessionDuration,
      pageViews: this.session.pageViews,
      eventsCount: this.session.events.length,
      uniqueEvents: [...new Set(this.session.events)].length
    });

    // Force process remaining events
    if (this.eventQueue.length > 0) {
      // Use sendBeacon for reliable delivery on page unload
      this.sendBeaconBatch();
    }
  }

  // Send events using sendBeacon for page unload
  private sendBeaconBatch(): void {
    if (this.eventQueue.length === 0) return;

    try {
      const batch = [...this.eventQueue];
      const payload = JSON.stringify({
        events: batch,
        sessionId: this.session.sessionId,
        timestamp: new Date().toISOString()
      });

      // Use sendBeacon if available
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/analytics/batch', payload);
      }
    } catch (error) {
      console.error('Failed to send beacon batch:', error);
    }
  }

  // Get analytics summary
  async getAnalyticsSummary(timeframe: '1h' | '24h' | '7d' | '30d' = '24h'): Promise<any> {
    try {
      const timeMap = {
        '1h': '1 hour',
        '24h': '1 day',
        '7d': '7 days',
        '30d': '30 days'
      };

      const { data, error } = await supabase
        .from('user_engagement_summary')
        .select('*')
        .gte('hour_bucket', `now() - interval '${timeMap[timeframe]}'`);

      if (error) throw error;

      return data;
    } catch (error) {
      errorTracker.logError({
        message: `Failed to get analytics summary: ${(error as Error).message}`,
        stack: (error as Error).stack,
        severity: 'medium' as any,
        category: 'database' as any,
        context: {
          timeframe,
          timestamp: new Date().toISOString()
        }
      });
      return null;
    }
  }

  // Enable/disable analytics
  setAnalyticsConsent(enabled: boolean): void {
    this.isEnabled = enabled;
    localStorage.setItem('analytics_consent', enabled.toString());
    
    if (enabled) {
      this.trackEvent('feature_usage', {
        feature: 'analytics',
        action: 'consent_granted'
      });
    }
  }

  // Get current session info
  getSessionInfo(): UserSession {
    return { ...this.session };
  }
}

// Create singleton instance
export const analytics = new AnalyticsService();

// Export utility functions
export const trackPageView = (page: string, data?: Record<string, any>) => {
  analytics.trackPageView(page, data);
};

export const trackUserAction = (action: string, element?: string, data?: Record<string, any>) => {
  analytics.trackUserAction(action, element, data);
};

export const trackFeatureUsage = (feature: string, action: string, data?: Record<string, any>) => {
  analytics.trackFeatureUsage(feature, action, data);
};

export const trackFormSubmit = (formName: string, success: boolean, data?: Record<string, any>) => {
  analytics.trackFormSubmit(formName, success, data);
};

export const trackSearch = (query: string, results: number, data?: Record<string, any>) => {
  analytics.trackSearch(query, results, data);
};