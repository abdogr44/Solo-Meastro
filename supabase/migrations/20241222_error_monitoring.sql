-- Error Monitoring and Performance Metrics Tables
-- Personal Journal MVP - Production monitoring infrastructure

-- Create error_logs table
CREATE TABLE IF NOT EXISTS error_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    message TEXT NOT NULL,
    stack TEXT,
    severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
    category TEXT NOT NULL CHECK (category IN ('authentication', 'database', 'network', 'validation', 'permission', 'performance', 'ui', 'unknown')),
    context JSONB NOT NULL DEFAULT '{}',
    resolved BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create performance_metrics table
CREATE TABLE IF NOT EXISTS performance_metrics (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    metric_name TEXT NOT NULL,
    value NUMERIC NOT NULL,
    unit TEXT NOT NULL DEFAULT 'ms',
    context JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create user_analytics table
CREATE TABLE IF NOT EXISTS user_analytics (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    event_name TEXT NOT NULL,
    event_data JSONB NOT NULL DEFAULT '{}',
    session_id TEXT,
    page_url TEXT,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create system_health table for monitoring dashboard
CREATE TABLE IF NOT EXISTS system_health (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    metric_type TEXT NOT NULL CHECK (metric_type IN ('cpu', 'memory', 'disk', 'network', 'database', 'api_response_time')),
    value NUMERIC NOT NULL,
    unit TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('healthy', 'warning', 'critical')),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_error_logs_severity ON error_logs(severity);
CREATE INDEX IF NOT EXISTS idx_error_logs_category ON error_logs(category);
CREATE INDEX IF NOT EXISTS idx_error_logs_created_at ON error_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_error_logs_resolved ON error_logs(resolved);
CREATE INDEX IF NOT EXISTS idx_error_logs_context_user_id ON error_logs ((context->>'userId'));

CREATE INDEX IF NOT EXISTS idx_performance_metrics_name ON performance_metrics(metric_name);
CREATE INDEX IF NOT EXISTS idx_performance_metrics_created_at ON performance_metrics(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_performance_metrics_context_session ON performance_metrics ((context->>'sessionId'));

CREATE INDEX IF NOT EXISTS idx_user_analytics_user_id ON user_analytics(user_id);
CREATE INDEX IF NOT EXISTS idx_user_analytics_event_name ON user_analytics(event_name);
CREATE INDEX IF NOT EXISTS idx_user_analytics_created_at ON user_analytics(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_analytics_session_id ON user_analytics(session_id);

CREATE INDEX IF NOT EXISTS idx_system_health_metric_type ON system_health(metric_type);
CREATE INDEX IF NOT EXISTS idx_system_health_status ON system_health(status);
CREATE INDEX IF NOT EXISTS idx_system_health_created_at ON system_health(created_at DESC);

-- Create updated_at trigger for error_logs
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_error_logs_updated_at
    BEFORE UPDATE ON error_logs
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Enable Row Level Security
ALTER TABLE error_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE performance_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_health ENABLE ROW LEVEL SECURITY;

-- RLS Policies for error_logs
-- Allow authenticated users to insert their own errors
CREATE POLICY "Users can insert error logs" ON error_logs
    FOR INSERT WITH CHECK (true); -- Allow all inserts for error tracking

-- Allow authenticated users to view error logs (for admin dashboard)
CREATE POLICY "Authenticated users can view error logs" ON error_logs
    FOR SELECT USING (auth.role() = 'authenticated');

-- Allow service role to manage all error logs
CREATE POLICY "Service role can manage error logs" ON error_logs
    FOR ALL USING (auth.role() = 'service_role');

-- RLS Policies for performance_metrics
CREATE POLICY "Users can insert performance metrics" ON performance_metrics
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Authenticated users can view performance metrics" ON performance_metrics
    FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Service role can manage performance metrics" ON performance_metrics
    FOR ALL USING (auth.role() = 'service_role');

-- RLS Policies for user_analytics
CREATE POLICY "Users can insert their own analytics" ON user_analytics
    FOR INSERT WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY "Users can view their own analytics" ON user_analytics
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage user analytics" ON user_analytics
    FOR ALL USING (auth.role() = 'service_role');

-- RLS Policies for system_health
CREATE POLICY "Service role can manage system health" ON system_health
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Authenticated users can view system health" ON system_health
    FOR SELECT USING (auth.role() = 'authenticated');

-- Grant permissions to anon and authenticated roles
GRANT INSERT ON error_logs TO anon;
GRANT INSERT ON error_logs TO authenticated;
GRANT SELECT ON error_logs TO authenticated;

GRANT INSERT ON performance_metrics TO anon;
GRANT INSERT ON performance_metrics TO authenticated;
GRANT SELECT ON performance_metrics TO authenticated;

GRANT INSERT, SELECT ON user_analytics TO authenticated;

GRANT SELECT ON system_health TO authenticated;

-- Create views for common queries
CREATE OR REPLACE VIEW error_summary AS
SELECT 
    severity,
    category,
    COUNT(*) as count,
    COUNT(*) FILTER (WHERE resolved = false) as unresolved_count,
    MAX(created_at) as latest_occurrence
FROM error_logs 
WHERE created_at >= NOW() - INTERVAL '24 hours'
GROUP BY severity, category
ORDER BY count DESC;

CREATE OR REPLACE VIEW performance_summary AS
SELECT 
    metric_name,
    AVG(value) as avg_value,
    MIN(value) as min_value,
    MAX(value) as max_value,
    COUNT(*) as sample_count,
    unit
FROM performance_metrics 
WHERE created_at >= NOW() - INTERVAL '1 hour'
GROUP BY metric_name, unit
ORDER BY avg_value DESC;

CREATE OR REPLACE VIEW user_engagement_summary AS
SELECT 
    event_name,
    COUNT(*) as event_count,
    COUNT(DISTINCT user_id) as unique_users,
    COUNT(DISTINCT session_id) as unique_sessions,
    DATE_TRUNC('hour', created_at) as hour_bucket
FROM user_analytics 
WHERE created_at >= NOW() - INTERVAL '24 hours'
GROUP BY event_name, hour_bucket
ORDER BY hour_bucket DESC, event_count DESC;

-- Grant access to views
GRANT SELECT ON error_summary TO authenticated;
GRANT SELECT ON performance_summary TO authenticated;
GRANT SELECT ON user_engagement_summary TO authenticated;

-- Create function to clean up old data (for maintenance)
CREATE OR REPLACE FUNCTION cleanup_monitoring_data()
RETURNS void AS $$
BEGIN
    -- Delete error logs older than 90 days
    DELETE FROM error_logs WHERE created_at < NOW() - INTERVAL '90 days';
    
    -- Delete performance metrics older than 30 days
    DELETE FROM performance_metrics WHERE created_at < NOW() - INTERVAL '30 days';
    
    -- Delete user analytics older than 180 days
    DELETE FROM user_analytics WHERE created_at < NOW() - INTERVAL '180 days';
    
    -- Delete system health data older than 7 days
    DELETE FROM system_health WHERE created_at < NOW() - INTERVAL '7 days';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to get system health status
CREATE OR REPLACE FUNCTION get_system_health_status()
RETURNS TABLE (
    metric_type TEXT,
    current_value NUMERIC,
    status TEXT,
    last_updated TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
    RETURN QUERY
    SELECT DISTINCT ON (sh.metric_type)
        sh.metric_type,
        sh.value as current_value,
        sh.status,
        sh.created_at as last_updated
    FROM system_health sh
    ORDER BY sh.metric_type, sh.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION cleanup_monitoring_data() TO service_role;
GRANT EXECUTE ON FUNCTION get_system_health_status() TO authenticated;

COMMIT;