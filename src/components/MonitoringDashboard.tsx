/**
 * Monitoring Dashboard Component
 * Personal Journal MVP - System health and analytics overview
 */

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { Alert, AlertDescription } from './ui/alert';
import { 
  Activity, 
  AlertTriangle, 
  BarChart3, 
  CheckCircle, 
  Clock, 
  Database, 
  Globe, 
  RefreshCw, 
  Server, 
  TrendingUp, 
  Users, 
  Zap,
  XCircle
} from 'lucide-react';
import { 
  LineChart, 
  Line, 
  AreaChart, 
  Area, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell
} from 'recharts';
import { supabase } from '../services/supabase';
import { errorTracker } from '../services/errorTracking';
import { analytics } from '../services/analytics';
import { toast } from 'sonner';

// Interfaces
interface SystemHealth {
  metric_type: string;
  current_value: number;
  status: 'healthy' | 'warning' | 'critical';
  last_updated: string;
}

interface ErrorSummary {
  severity: string;
  category: string;
  count: number;
  unresolved_count: number;
  latest_occurrence: string;
}

interface PerformanceSummary {
  metric_name: string;
  avg_value: number;
  min_value: number;
  max_value: number;
  sample_count: number;
  unit: string;
}

interface AnalyticsSummary {
  event_name: string;
  event_count: number;
  unique_users: number;
  unique_sessions: number;
  hour_bucket: string;
}

const MonitoringDashboard: React.FC = () => {
  const [systemHealth, setSystemHealth] = useState<SystemHealth[]>([]);
  const [errorSummary, setErrorSummary] = useState<ErrorSummary[]>([]);
  const [performanceSummary, setPerformanceSummary] = useState<PerformanceSummary[]>([]);
  const [analyticsSummary, setAnalyticsSummary] = useState<AnalyticsSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const [autoRefresh, setAutoRefresh] = useState(true);

  // Fetch all monitoring data
  const fetchMonitoringData = async () => {
    try {
      setLoading(true);

      // Fetch system health
      const { data: healthData, error: healthError } = await supabase
        .rpc('get_system_health_status');
      
      if (healthError) throw healthError;
      setSystemHealth(healthData || []);

      // Fetch error summary
      const { data: errorData, error: errorError } = await supabase
        .from('error_summary')
        .select('*');
      
      if (errorError) throw errorError;
      setErrorSummary(errorData || []);

      // Fetch performance summary
      const { data: perfData, error: perfError } = await supabase
        .from('performance_summary')
        .select('*');
      
      if (perfError) throw perfError;
      setPerformanceSummary(perfData || []);

      // Fetch analytics summary
      const { data: analyticsData, error: analyticsError } = await supabase
        .from('user_engagement_summary')
        .select('*')
        .order('hour_bucket', { ascending: false })
        .limit(24);
      
      if (analyticsError) throw analyticsError;
      setAnalyticsSummary(analyticsData || []);

      setLastRefresh(new Date());
      toast.success('Monitoring data refreshed');

    } catch (error) {
      console.error('Failed to fetch monitoring data:', error);
      errorTracker.logError({
        message: `Failed to fetch monitoring data: ${(error as Error).message}`,
        stack: (error as Error).stack,
        severity: 'high' as any,
        category: 'database' as any,
        context: {
          timestamp: new Date().toISOString()
        }
      });
      toast.error('Failed to load monitoring data');
    } finally {
      setLoading(false);
    }
  };

  // Auto-refresh effect
  useEffect(() => {
    fetchMonitoringData();

    if (autoRefresh) {
      const interval = setInterval(fetchMonitoringData, 30000); // 30 seconds
      return () => clearInterval(interval);
    }
  }, [autoRefresh]);

  // Get status color
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'text-green-600';
      case 'warning': return 'text-yellow-600';
      case 'critical': return 'text-red-600';
      default: return 'text-gray-600';
    }
  };

  // Get status icon
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy': return <CheckCircle className="h-4 w-4" />;
      case 'warning': return <AlertTriangle className="h-4 w-4" />;
      case 'critical': return <XCircle className="h-4 w-4" />;
      default: return <Activity className="h-4 w-4" />;
    }
  };

  // Calculate overall system status
  const getOverallStatus = () => {
    if (systemHealth.some(h => h.status === 'critical')) return 'critical';
    if (systemHealth.some(h => h.status === 'warning')) return 'warning';
    return 'healthy';
  };

  // Prepare chart data
  const errorChartData = errorSummary.map(item => ({
    name: item.category,
    total: item.count,
    unresolved: item.unresolved_count,
    resolved: item.count - item.unresolved_count
  }));

  const performanceChartData = performanceSummary.map(item => ({
    name: item.metric_name.replace('_', ' '),
    avg: item.avg_value,
    min: item.min_value,
    max: item.max_value,
    samples: item.sample_count
  }));

  const analyticsChartData = analyticsSummary
    .slice(0, 12)
    .reverse()
    .map(item => ({
      time: new Date(item.hour_bucket).toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit' 
      }),
      events: item.event_count,
      users: item.unique_users,
      sessions: item.unique_sessions
    }));

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="h-8 w-8 animate-spin" />
        <span className="ml-2">Loading monitoring data...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">System Monitoring</h1>
          <p className="text-muted-foreground">
            Last updated: {lastRefresh.toLocaleTimeString()}
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <Button
            variant={autoRefresh ? 'default' : 'outline'}
            size="sm"
            onClick={() => setAutoRefresh(!autoRefresh)}
          >
            <Activity className="h-4 w-4 mr-2" />
            Auto Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchMonitoringData}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* System Status Overview */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">System Status</CardTitle>
            <div className={getStatusColor(getOverallStatus())}>
              {getStatusIcon(getOverallStatus())}
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold capitalize">
              {getOverallStatus()}
            </div>
            <p className="text-xs text-muted-foreground">
              {systemHealth.length} metrics monitored
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Errors</CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {errorSummary.reduce((sum, item) => sum + item.unresolved_count, 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              {errorSummary.reduce((sum, item) => sum + item.count, 0)} total errors
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Performance</CardTitle>
            <Zap className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {performanceSummary.find(p => p.metric_name === 'page_load_time')?.avg_value.toFixed(0) || 'N/A'}ms
            </div>
            <p className="text-xs text-muted-foreground">
              Average page load time
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Users</CardTitle>
            <Users className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {analyticsSummary.reduce((sum, item) => sum + item.unique_users, 0)}
            </div>
            <p className="text-xs text-muted-foreground">
              Last 24 hours
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Monitoring Tabs */}
      <Tabs defaultValue="system" className="space-y-4">
        <TabsList>
          <TabsTrigger value="system">System Health</TabsTrigger>
          <TabsTrigger value="errors">Error Tracking</TabsTrigger>
          <TabsTrigger value="performance">Performance</TabsTrigger>
          <TabsTrigger value="analytics">User Analytics</TabsTrigger>
        </TabsList>

        {/* System Health Tab */}
        <TabsContent value="system" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {systemHealth.map((health, index) => (
              <Card key={index}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium capitalize">
                    {health.metric_type.replace('_', ' ')}
                  </CardTitle>
                  <div className={getStatusColor(health.status)}>
                    {getStatusIcon(health.status)}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {health.current_value.toFixed(2)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Updated: {new Date(health.last_updated).toLocaleTimeString()}
                  </p>
                  <Badge 
                    variant={health.status === 'healthy' ? 'default' : 
                            health.status === 'warning' ? 'secondary' : 'destructive'}
                    className="mt-2"
                  >
                    {health.status}
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Error Tracking Tab */}
        <TabsContent value="errors" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Error Distribution</CardTitle>
                <CardDescription>Errors by category and resolution status</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={errorChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="resolved" stackId="a" fill="#10b981" name="Resolved" />
                    <Bar dataKey="unresolved" stackId="a" fill="#ef4444" name="Unresolved" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Error Summary</CardTitle>
                <CardDescription>Recent error statistics</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {errorSummary.map((error, index) => (
                    <div key={index} className="flex items-center justify-between p-3 border rounded">
                      <div>
                        <p className="font-medium capitalize">{error.category}</p>
                        <p className="text-sm text-muted-foreground">
                          Severity: {error.severity}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">{error.count} total</p>
                        <p className="text-sm text-red-600">
                          {error.unresolved_count} unresolved
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Performance Tab */}
        <TabsContent value="performance" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Performance Metrics</CardTitle>
              <CardDescription>Average response times and performance indicators</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={400}>
                <BarChart data={performanceChartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="avg" fill="#3b82f6" name="Average" />
                  <Bar dataKey="max" fill="#ef4444" name="Maximum" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Analytics Tab */}
        <TabsContent value="analytics" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>User Engagement</CardTitle>
              <CardDescription>User activity over the last 12 hours</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={400}>
                <AreaChart data={analyticsChartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="time" />
                  <YAxis />
                  <Tooltip />
                  <Area 
                    type="monotone" 
                    dataKey="events" 
                    stackId="1" 
                    stroke="#8884d8" 
                    fill="#8884d8" 
                    name="Events"
                  />
                  <Area 
                    type="monotone" 
                    dataKey="users" 
                    stackId="2" 
                    stroke="#82ca9d" 
                    fill="#82ca9d" 
                    name="Users"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default MonitoringDashboard;