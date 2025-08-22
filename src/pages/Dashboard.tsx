import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import type { JournalEntry, Topic } from '../lib/supabase'
import { batchedQueries } from '../utils/queryBatcher'
import performanceMonitor from '../utils/performanceMonitor'
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  ComposedChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts'
import {
  Calendar,
  TrendingUp,
  BookOpen,
  Heart,
  Target,
  Award,
  Activity,
  BarChart3,
  PieChart as PieChartIcon,
  Filter,
  Download,
  RefreshCw,
  Users,
  Clock,
  LogOut,
  ArrowLeft
} from 'lucide-react'

interface DashboardMetrics {
  totalEntries: number
  currentStreak: number
  averageMood: number
  entriesThisMonth: number
  mostUsedTopic: string
  longestStreak: number
}

interface MoodData {
  date: string
  mood: number
  entries: number
}

interface TopicData {
  name: string
  count: number
  color: string
}

interface WeeklyData {
  week: string
  entries: number
  avgMood: number
}

const Dashboard = React.memo(() => {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    totalEntries: 0,
    currentStreak: 0,
    averageMood: 0,
    entriesThisMonth: 0,
    mostUsedTopic: '',
    longestStreak: 0
  })
  const [moodData, setMoodData] = useState<MoodData[]>([])
  const [topicData, setTopicData] = useState<TopicData[]>([])
  const [weeklyData, setWeeklyData] = useState<WeeklyData[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [dateRange, setDateRange] = useState('30') // days
  const [chartType, setChartType] = useState<'line' | 'area' | 'bar'>('line')

  const loadDashboardData = useCallback(async () => {
    if (!user) return
    
    setIsLoading(true)
    try {
      // Use performance monitoring and batched queries
      await performanceMonitor.measureAsync('dashboard-load', async () => {
        const [moodTrends, topicFreq, weeklySummary, userAnalytics] = await Promise.all([
          batchedQueries.getMoodTrends(user.id, parseInt(dateRange)),
          batchedQueries.getTopicFrequency(user.id, parseInt(dateRange)),
          batchedQueries.getWeeklySummary(user.id, Math.ceil(parseInt(dateRange) / 7)),
          batchedQueries.getUserAnalytics(user.id)
        ])

        // Process mood data
        const processedMoodData = moodTrends?.map((item: any) => ({
          date: new Date(item.entry_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          mood: parseFloat(item.avg_mood) || 0,
          entries: parseInt(item.entry_count) || 0
        })) || []

        // Process topic data
        const processedTopicData = topicFreq?.map((item: any) => ({
          name: item.topic_name,
          count: parseInt(item.frequency) || 0,
          color: item.topic_color || '#8B5CF6'
        })).slice(0, 8) || []

        // Process weekly data
        const processedWeeklyData = weeklySummary?.map((item: any) => ({
          week: new Date(item.week_start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          entries: parseInt(item.entry_count) || 0,
          avgMood: parseFloat(item.avg_mood) || 0
        })) || []

        // Set all data
        setMoodData(processedMoodData)
        setTopicData(processedTopicData)
        setWeeklyData(processedWeeklyData)

        // Set metrics from user analytics
        if (userAnalytics) {
          setMetrics({
            totalEntries: userAnalytics.total_entries || 0,
            currentStreak: 0, // Will calculate separately
            averageMood: Math.round((userAnalytics.avg_mood || 0) * 10) / 10,
            entriesThisMonth: 0, // Will calculate separately
            mostUsedTopic: processedTopicData[0]?.name || '',
            longestStreak: 0 // Will calculate separately
          })
        }
      })
    } catch (error) {
      console.error('Error loading dashboard data:', error)
    } finally {
      setIsLoading(false)
    }
  }, [user, dateRange])

  useEffect(() => {
    if (user) {
      loadDashboardData()
      
      // Set up real-time subscriptions with debouncing
      const journalEntriesSubscription = supabase
        .channel('dashboard-journal-entries')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'journal_entries',
            filter: `user_id=eq.${user.id}`
          },
          () => {
            // Invalidate cache and refresh data
            performanceMonitor.invalidateCache(`.*${user.id}.*`)
            setTimeout(loadDashboardData, 1000) // Debounce refreshes
          }
        )
        .subscribe()

      const journalTopicsSubscription = supabase
        .channel('dashboard-journal-topics')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'journal_entry_topics'
          },
          () => {
            // Invalidate topic-related cache
            performanceMonitor.invalidateCache('topic-frequency.*')
            setTimeout(loadDashboardData, 1000)
          }
        )
        .subscribe()

      // Cleanup subscriptions on unmount
      return () => {
        supabase.removeChannel(journalEntriesSubscription)
        supabase.removeChannel(journalTopicsSubscription)
      }
    }
  }, [user, dateRange, loadDashboardData])

  // Individual loading functions replaced by optimized batched approach above

  const calculateCurrentStreak = useCallback((entries: JournalEntry[]): number => {
    if (!entries.length) return 0

    const sortedEntries = entries.sort((a, b) => new Date(b.entry_date).getTime() - new Date(a.entry_date).getTime())
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    
    let streak = 0
    let currentDate = new Date(today)
    
    for (const entry of sortedEntries) {
      const entryDate = new Date(entry.entry_date)
      entryDate.setHours(0, 0, 0, 0)
      
      if (entryDate.getTime() === currentDate.getTime()) {
        streak++
        currentDate.setDate(currentDate.getDate() - 1)
      } else if (entryDate.getTime() < currentDate.getTime()) {
        break
      }
    }
    
    return streak
  }, [])

  const calculateLongestStreak = useCallback((entries: JournalEntry[]): number => {
    if (!entries.length) return 0

    const sortedEntries = entries.sort((a, b) => new Date(a.entry_date).getTime() - new Date(b.entry_date).getTime())
    let longestStreak = 0
    let currentStreak = 1
    
    for (let i = 1; i < sortedEntries.length; i++) {
      const prevDate = new Date(sortedEntries[i - 1].entry_date)
      const currentDate = new Date(sortedEntries[i].entry_date)
      const diffTime = currentDate.getTime() - prevDate.getTime()
      const diffDays = diffTime / (1000 * 60 * 60 * 24)
      
      if (diffDays === 1) {
        currentStreak++
      } else {
        longestStreak = Math.max(longestStreak, currentStreak)
        currentStreak = 1
      }
    }
    
    return Math.max(longestStreak, currentStreak)
  }, [])

  // Old individual loading functions removed - using optimized batched queries above

  const refreshData = useCallback(() => {
    // Clear cache and reload data
    performanceMonitor.clearCache()
    loadDashboardData()
  }, [loadDashboardData])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-50 to-blue-50 flex items-center justify-center">
        <div className="flex items-center space-x-2">
          <RefreshCw className="h-6 w-6 animate-spin text-purple-600" />
          <span className="text-lg text-gray-600">Loading dashboard...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50">
      {/* Header */}
      <div className="bg-white/80 backdrop-blur-sm border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <button
                onClick={() => navigate('/journal')}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <ArrowLeft className="h-5 w-5 text-gray-600" />
              </button>
              <div className="p-2 bg-gradient-to-r from-purple-500 to-blue-600 rounded-lg">
                <BarChart3 className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Analytics Dashboard</h1>
                <p className="text-sm text-gray-600">Insights into your journaling journey</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => navigate('/journal')}
                className="flex items-center space-x-2 px-3 py-2 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
              >
                <BookOpen className="h-4 w-4" />
                <span className="hidden sm:inline">Journal</span>
              </button>
              <button
                onClick={signOut}
                className="flex items-center space-x-2 px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
            <div className="flex items-center space-x-4">
              {/* Date Range Filter */}
              <select
                value={dateRange}
                onChange={(e) => setDateRange(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              >
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 3 months</option>
                <option value="365">Last year</option>
              </select>
              
              {/* Chart Type Toggle */}
              <div className="flex bg-gray-100 rounded-lg p-1">
                <button
                  onClick={() => setChartType('line')}
                  className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                    chartType === 'line'
                      ? 'bg-white text-purple-600 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Line
                </button>
                <button
                  onClick={() => setChartType('area')}
                  className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                    chartType === 'area'
                      ? 'bg-white text-purple-600 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Area
                </button>
                <button
                  onClick={() => setChartType('bar')}
                  className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                    chartType === 'bar'
                      ? 'bg-white text-purple-600 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Bar
                </button>
              </div>
              
              <button
                onClick={refreshData}
                className="p-2 text-gray-600 hover:text-purple-600 transition-colors"
                title="Refresh data"
              >
                <RefreshCw className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Metrics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-6 mb-8">
          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Entries</p>
                <p className="text-2xl font-bold text-gray-900">{metrics.totalEntries}</p>
              </div>
              <div className="p-3 bg-purple-100 rounded-lg">
                <BookOpen className="h-6 w-6 text-purple-600" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Current Streak</p>
                <p className="text-2xl font-bold text-gray-900">{metrics.currentStreak}</p>
                <p className="text-xs text-gray-500">days</p>
              </div>
              <div className="p-3 bg-orange-100 rounded-lg">
                <Activity className="h-6 w-6 text-orange-600" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Average Mood</p>
                <p className="text-2xl font-bold text-gray-900">{metrics.averageMood}</p>
                <p className="text-xs text-gray-500">out of 10</p>
              </div>
              <div className="p-3 bg-pink-100 rounded-lg">
                <Heart className="h-6 w-6 text-pink-600" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">This Month</p>
                <p className="text-2xl font-bold text-gray-900">{metrics.entriesThisMonth}</p>
                <p className="text-xs text-gray-500">entries</p>
              </div>
              <div className="p-3 bg-blue-100 rounded-lg">
                <Calendar className="h-6 w-6 text-blue-600" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Longest Streak</p>
                <p className="text-2xl font-bold text-gray-900">{metrics.longestStreak}</p>
                <p className="text-xs text-gray-500">days</p>
              </div>
              <div className="p-3 bg-green-100 rounded-lg">
                <Award className="h-6 w-6 text-green-600" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Top Topic</p>
                <p className="text-lg font-bold text-gray-900 truncate">
                  {metrics.mostUsedTopic || 'None'}
                </p>
              </div>
              <div className="p-3 bg-indigo-100 rounded-lg">
                <Target className="h-6 w-6 text-indigo-600" />
              </div>
            </div>
          </div>
        </div>

        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Mood Tracking Chart */}
          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-gray-900">Mood Tracking</h3>
              <TrendingUp className="h-5 w-5 text-gray-400" />
            </div>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                {(() => {
                  const tooltipStyle = {
                    backgroundColor: 'white',
                    border: '1px solid #e5e7eb',
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                  }
                  
                  if (chartType === 'line') {
                    return (
                      <LineChart data={moodData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="date" stroke="#6b7280" fontSize={12} />
                        <YAxis domain={[0, 10]} stroke="#6b7280" fontSize={12} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Line 
                          type="monotone" 
                          dataKey="mood" 
                          stroke="#8b5cf6" 
                          strokeWidth={3}
                          dot={{ fill: '#8b5cf6', strokeWidth: 2, r: 4 }}
                          activeDot={{ r: 6, stroke: '#8b5cf6', strokeWidth: 2 }}
                        />
                      </LineChart>
                    )
                  }
                  
                  if (chartType === 'area') {
                    return (
                      <AreaChart data={moodData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                        <XAxis dataKey="date" stroke="#6b7280" fontSize={12} />
                        <YAxis domain={[0, 10]} stroke="#6b7280" fontSize={12} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Area 
                          type="monotone" 
                          dataKey="mood" 
                          stroke="#8b5cf6" 
                          fill="#8b5cf6"
                          fillOpacity={0.3}
                          strokeWidth={2}
                        />
                      </AreaChart>
                    )
                  }
                  
                  return (
                    <BarChart data={moodData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="date" stroke="#6b7280" fontSize={12} />
                      <YAxis domain={[0, 10]} stroke="#6b7280" fontSize={12} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="mood" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  )
                })()
                }
              </ResponsiveContainer>
            </div>
          </div>

          {/* Topic Frequency Chart */}
          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-gray-900">Topic Frequency</h3>
              <PieChartIcon className="h-5 w-5 text-gray-400" />
            </div>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={topicData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="count"
                  >
                    {topicData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'white', 
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px',
                      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Weekly Progress Chart */}
          <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 lg:col-span-2">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-gray-900">Weekly Progress</h3>
              <BarChart3 className="h-5 w-5 text-gray-400" />
            </div>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={weeklyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="week" stroke="#6b7280" fontSize={12} />
                  <YAxis yAxisId="left" stroke="#6b7280" fontSize={12} />
                  <YAxis yAxisId="right" orientation="right" stroke="#6b7280" fontSize={12} />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'white', 
                      border: '1px solid #e5e7eb',
                      borderRadius: '8px',
                      boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                    }}
                  />
                  <Legend />
                  <Bar yAxisId="left" dataKey="entries" fill="#3b82f6" name="Entries" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="avgMood" stroke="#ef4444" name="Avg Mood" strokeWidth={3} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
})

export default Dashboard