-- Performance Optimization Migration
-- This migration adds indexes and optimizations for better query performance

-- Add composite indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_journal_entries_user_date 
    ON journal_entries(user_id, entry_date DESC);

CREATE INDEX IF NOT EXISTS idx_journal_entries_user_mood 
    ON journal_entries(user_id, mood) WHERE mood IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_journal_entries_user_created 
    ON journal_entries(user_id, created_at DESC);

-- Add text search index for content searching
CREATE INDEX IF NOT EXISTS idx_journal_entries_content_search 
    ON journal_entries USING gin(to_tsvector('english', title || ' ' || content));

-- Add partial index for recent entries (using static date comparison)
CREATE INDEX IF NOT EXISTS idx_journal_entries_recent 
    ON journal_entries(user_id, entry_date DESC);

-- Optimize junction table with composite index
CREATE INDEX IF NOT EXISTS idx_journal_entry_topics_covering 
    ON journal_entry_topics(journal_entry_id, topic_id, created_at);

-- Add index for topic frequency analysis
CREATE INDEX IF NOT EXISTS idx_journal_entry_topics_topic_created 
    ON journal_entry_topics(topic_id, created_at DESC);

-- Create materialized view for analytics dashboard
CREATE MATERIALIZED VIEW IF NOT EXISTS user_analytics_summary AS
SELECT 
    je.user_id,
    COUNT(*) as total_entries,
    AVG(je.mood) as avg_mood,
    MIN(je.entry_date) as first_entry_date,
    MAX(je.entry_date) as last_entry_date,
    COUNT(DISTINCT DATE_TRUNC('week', je.entry_date)) as weeks_active,
    COUNT(DISTINCT DATE_TRUNC('month', je.entry_date)) as months_active
FROM journal_entries je
GROUP BY je.user_id;

-- Create unique index on materialized view
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_analytics_summary_user_id 
    ON user_analytics_summary(user_id);

-- Create function to refresh analytics summary
CREATE OR REPLACE FUNCTION refresh_user_analytics()
RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY user_analytics_summary;
END;
$$ LANGUAGE plpgsql;

-- Create function for efficient topic frequency calculation
CREATE OR REPLACE FUNCTION get_topic_frequency(p_user_id UUID, p_days_back INTEGER DEFAULT 30)
RETURNS TABLE(
    topic_id UUID,
    topic_name VARCHAR(100),
    topic_color VARCHAR(7),
    frequency BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id,
        t.name,
        t.color,
        COUNT(jet.id) as frequency
    FROM topics t
    LEFT JOIN journal_entry_topics jet ON t.id = jet.topic_id
    LEFT JOIN journal_entries je ON jet.journal_entry_id = je.id
    WHERE je.user_id = p_user_id 
        AND je.entry_date >= CURRENT_DATE - INTERVAL '1 day' * p_days_back
    GROUP BY t.id, t.name, t.color
    HAVING COUNT(jet.id) > 0
    ORDER BY frequency DESC;
END;
$$ LANGUAGE plpgsql;

-- Create function for efficient mood trend calculation
CREATE OR REPLACE FUNCTION get_mood_trends(p_user_id UUID, p_days_back INTEGER DEFAULT 30)
RETURNS TABLE(
    entry_date DATE,
    avg_mood NUMERIC,
    entry_count BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        je.entry_date,
        AVG(je.mood::NUMERIC) as avg_mood,
        COUNT(*) as entry_count
    FROM journal_entries je
    WHERE je.user_id = p_user_id 
        AND je.entry_date >= CURRENT_DATE - INTERVAL '1 day' * p_days_back
        AND je.mood IS NOT NULL
    GROUP BY je.entry_date
    ORDER BY je.entry_date DESC;
END;
$$ LANGUAGE plpgsql;

-- Create function for efficient weekly summary
CREATE OR REPLACE FUNCTION get_weekly_summary(p_user_id UUID, p_weeks_back INTEGER DEFAULT 4)
RETURNS TABLE(
    week_start DATE,
    entry_count BIGINT,
    avg_mood NUMERIC,
    top_topics TEXT[]
) AS $$
BEGIN
    RETURN QUERY
    WITH weekly_data AS (
        SELECT 
            DATE_TRUNC('week', je.entry_date)::DATE as week_start,
            COUNT(*) as entry_count,
            AVG(je.mood::NUMERIC) as avg_mood
        FROM journal_entries je
        WHERE je.user_id = p_user_id 
            AND je.entry_date >= CURRENT_DATE - INTERVAL '1 week' * p_weeks_back
        GROUP BY DATE_TRUNC('week', je.entry_date)
    ),
    weekly_topics AS (
        SELECT 
            DATE_TRUNC('week', je.entry_date)::DATE as week_start,
            ARRAY_AGG(DISTINCT t.name ORDER BY COUNT(*) DESC) as top_topics
        FROM journal_entries je
        JOIN journal_entry_topics jet ON je.id = jet.journal_entry_id
        JOIN topics t ON jet.topic_id = t.id
        WHERE je.user_id = p_user_id 
            AND je.entry_date >= CURRENT_DATE - INTERVAL '1 week' * p_weeks_back
        GROUP BY DATE_TRUNC('week', je.entry_date)
    )
    SELECT 
        wd.week_start,
        wd.entry_count,
        wd.avg_mood,
        COALESCE(wt.top_topics, ARRAY[]::TEXT[]) as top_topics
    FROM weekly_data wd
    LEFT JOIN weekly_topics wt ON wd.week_start = wt.week_start
    ORDER BY wd.week_start DESC;
END;
$$ LANGUAGE plpgsql;

-- Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION refresh_user_analytics() TO authenticated;
GRANT EXECUTE ON FUNCTION get_topic_frequency(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION get_mood_trends(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION get_weekly_summary(UUID, INTEGER) TO authenticated;

-- Grant select on materialized view
GRANT SELECT ON user_analytics_summary TO authenticated;

-- Create trigger to refresh analytics on entry changes
CREATE OR REPLACE FUNCTION trigger_refresh_analytics()
RETURNS TRIGGER AS $$
BEGIN
    -- Refresh analytics asynchronously (in production, consider using pg_cron or similar)
    PERFORM refresh_user_analytics();
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- Add trigger for automatic analytics refresh (commented out for performance)
-- CREATE TRIGGER refresh_analytics_on_entry_change
--     AFTER INSERT OR UPDATE OR DELETE ON journal_entries
--     FOR EACH STATEMENT
--     EXECUTE FUNCTION trigger_refresh_analytics();

-- Database-level optimizations are handled at the server level
-- These settings would be configured in postgresql.conf

-- Comments for monitoring
COMMENT ON MATERIALIZED VIEW user_analytics_summary IS 'Cached analytics data for dashboard performance';
COMMENT ON FUNCTION get_topic_frequency IS 'Optimized function for topic frequency analysis';
COMMENT ON FUNCTION get_mood_trends IS 'Optimized function for mood trend calculation';
COMMENT ON FUNCTION get_weekly_summary IS 'Optimized function for weekly summary data';