-- System Logs Table Migration
-- Personal Journal MVP - Centralized logging system

-- Create system_logs table
CREATE TABLE IF NOT EXISTS system_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    level TEXT NOT NULL CHECK (level IN ('debug', 'info', 'warn', 'error', 'fatal')),
    category TEXT NOT NULL CHECK (category IN (
        'auth', 'database', 'api', 'ui', 'performance', 
        'security', 'system', 'user_action', 'business_logic'
    )),
    message TEXT NOT NULL,
    context JSONB,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    session_id TEXT,
    request_id TEXT,
    source TEXT,
    stack_trace TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_system_logs_timestamp ON system_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_system_logs_level ON system_logs(level);
CREATE INDEX IF NOT EXISTS idx_system_logs_category ON system_logs(category);
CREATE INDEX IF NOT EXISTS idx_system_logs_user_id ON system_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_system_logs_session_id ON system_logs(session_id);
CREATE INDEX IF NOT EXISTS idx_system_logs_created_at ON system_logs(created_at DESC);

-- Create composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_system_logs_level_timestamp ON system_logs(level, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_system_logs_category_timestamp ON system_logs(category, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_system_logs_user_timestamp ON system_logs(user_id, timestamp DESC) WHERE user_id IS NOT NULL;

-- Create updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_system_logs_updated_at
    BEFORE UPDATE ON system_logs
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE system_logs ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
-- Allow authenticated users to insert their own logs
CREATE POLICY "Users can insert their own logs" ON system_logs
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

-- Allow authenticated users to read their own logs
CREATE POLICY "Users can read their own logs" ON system_logs
    FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id OR user_id IS NULL);

-- Allow service role to manage all logs (for admin/monitoring)
CREATE POLICY "Service role can manage all logs" ON system_logs
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- Create log summary view
CREATE OR REPLACE VIEW log_summary AS
SELECT 
    level,
    category,
    COUNT(*) as log_count,
    COUNT(DISTINCT user_id) as unique_users,
    COUNT(DISTINCT session_id) as unique_sessions,
    MIN(timestamp) as first_occurrence,
    MAX(timestamp) as last_occurrence,
    DATE_TRUNC('hour', timestamp) as hour_bucket
FROM system_logs
WHERE timestamp >= NOW() - INTERVAL '24 hours'
GROUP BY level, category, DATE_TRUNC('hour', timestamp)
ORDER BY hour_bucket DESC, log_count DESC;

-- Create error log summary view
CREATE OR REPLACE VIEW error_log_summary AS
SELECT 
    level,
    category,
    message,
    COUNT(*) as occurrence_count,
    COUNT(DISTINCT user_id) as affected_users,
    MIN(timestamp) as first_seen,
    MAX(timestamp) as last_seen,
    array_agg(DISTINCT session_id) as affected_sessions
FROM system_logs
WHERE level IN ('error', 'fatal')
    AND timestamp >= NOW() - INTERVAL '7 days'
GROUP BY level, category, message
HAVING COUNT(*) > 1
ORDER BY occurrence_count DESC, last_seen DESC;

-- Create performance log summary view
CREATE OR REPLACE VIEW performance_log_summary AS
SELECT 
    category,
    (context->>'operation') as operation,
    COUNT(*) as operation_count,
    AVG((context->>'duration_ms')::numeric) as avg_duration_ms,
    MIN((context->>'duration_ms')::numeric) as min_duration_ms,
    MAX((context->>'duration_ms')::numeric) as max_duration_ms,
    PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY (context->>'duration_ms')::numeric) as p95_duration_ms,
    DATE_TRUNC('hour', timestamp) as hour_bucket
FROM system_logs
WHERE category = 'performance'
    AND context ? 'duration_ms'
    AND timestamp >= NOW() - INTERVAL '24 hours'
GROUP BY category, (context->>'operation'), DATE_TRUNC('hour', timestamp)
ORDER BY hour_bucket DESC, avg_duration_ms DESC;

-- Create user activity summary view
CREATE OR REPLACE VIEW user_activity_summary AS
SELECT 
    user_id,
    COUNT(*) as total_actions,
    COUNT(DISTINCT session_id) as session_count,
    array_agg(DISTINCT category) as categories_used,
    MIN(timestamp) as first_activity,
    MAX(timestamp) as last_activity,
    DATE_TRUNC('day', timestamp) as activity_date
FROM system_logs
WHERE user_id IS NOT NULL
    AND category = 'user_action'
    AND timestamp >= NOW() - INTERVAL '30 days'
GROUP BY user_id, DATE_TRUNC('day', timestamp)
ORDER BY activity_date DESC, total_actions DESC;

-- Create function to clean old logs
CREATE OR REPLACE FUNCTION cleanup_old_logs(retention_days INTEGER DEFAULT 30)
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER := 0;
    temp_count INTEGER;
BEGIN
    -- Delete logs older than retention period, but keep error/fatal logs longer
    DELETE FROM system_logs 
    WHERE timestamp < NOW() - (retention_days || ' days')::INTERVAL
        AND level NOT IN ('error', 'fatal');
    
    GET DIAGNOSTICS temp_count = ROW_COUNT;
    deleted_count := deleted_count + temp_count;
    
    -- Delete error/fatal logs older than 90 days
    DELETE FROM system_logs 
    WHERE timestamp < NOW() - INTERVAL '90 days'
        AND level IN ('error', 'fatal');
    
    GET DIAGNOSTICS temp_count = ROW_COUNT;
    deleted_count := deleted_count + temp_count;
    
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Create function to get system health from logs
CREATE OR REPLACE FUNCTION get_system_health_from_logs()
RETURNS TABLE(
    metric_type TEXT,
    current_value NUMERIC,
    status TEXT,
    last_updated TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        'error_rate'::TEXT as metric_type,
        COALESCE(
            (SELECT COUNT(*)::NUMERIC 
             FROM system_logs 
             WHERE level IN ('error', 'fatal') 
                 AND timestamp >= NOW() - INTERVAL '1 hour'
            ), 0
        ) as current_value,
        CASE 
            WHEN COALESCE(
                (SELECT COUNT(*) 
                 FROM system_logs 
                 WHERE level IN ('error', 'fatal') 
                     AND timestamp >= NOW() - INTERVAL '1 hour'
                ), 0
            ) = 0 THEN 'healthy'
            WHEN COALESCE(
                (SELECT COUNT(*) 
                 FROM system_logs 
                 WHERE level IN ('error', 'fatal') 
                     AND timestamp >= NOW() - INTERVAL '1 hour'
                ), 0
            ) <= 5 THEN 'warning'
            ELSE 'critical'
        END as status,
        NOW() as last_updated
    
    UNION ALL
    
    SELECT 
        'log_volume'::TEXT as metric_type,
        COALESCE(
            (SELECT COUNT(*)::NUMERIC 
             FROM system_logs 
             WHERE timestamp >= NOW() - INTERVAL '1 hour'
            ), 0
        ) as current_value,
        CASE 
            WHEN COALESCE(
                (SELECT COUNT(*) 
                 FROM system_logs 
                 WHERE timestamp >= NOW() - INTERVAL '1 hour'
                ), 0
            ) <= 1000 THEN 'healthy'
            WHEN COALESCE(
                (SELECT COUNT(*) 
                 FROM system_logs 
                 WHERE timestamp >= NOW() - INTERVAL '1 hour'
                ), 0
            ) <= 5000 THEN 'warning'
            ELSE 'critical'
        END as status,
        NOW() as last_updated;
END;
$$ LANGUAGE plpgsql;

-- Grant permissions
GRANT SELECT, INSERT ON system_logs TO authenticated;
GRANT ALL PRIVILEGES ON system_logs TO service_role;
GRANT SELECT ON log_summary TO authenticated;
GRANT SELECT ON error_log_summary TO authenticated;
GRANT SELECT ON performance_log_summary TO authenticated;
GRANT SELECT ON user_activity_summary TO authenticated;
GRANT EXECUTE ON FUNCTION cleanup_old_logs(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION get_system_health_from_logs() TO authenticated;

-- Create scheduled job to cleanup old logs (if pg_cron is available)
-- This would typically be set up separately in production
-- SELECT cron.schedule('cleanup-old-logs', '0 2 * * *', 'SELECT cleanup_old_logs(30);');

COMMIT;