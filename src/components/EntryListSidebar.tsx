import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import type { JournalEntry, Topic } from '../lib/supabase'
import { 
  Search, 
  Calendar, 
  Tag, 
  X, 
  ChevronLeft,
  Filter,
  BookOpen,
  Clock
} from 'lucide-react'

interface EntryListSidebarProps {
  isOpen: boolean
  onClose: () => void
  onEntrySelect: (entry: JournalEntry) => void
  currentEntryId?: string
}

interface FilterState {
  searchQuery: string
  startDate: string
  endDate: string
  selectedTopics: string[]
}

const EntryListSidebar = React.memo(function EntryListSidebar({ 
  isOpen, 
  onClose, 
  onEntrySelect, 
  currentEntryId 
}: EntryListSidebarProps) {
  const { user } = useAuth()
  const [entries, setEntries] = useState<JournalEntry[]>([])
  const [availableTopics, setAvailableTopics] = useState<Topic[]>([])
  const [loading, setLoading] = useState(true)
  const [showFilters, setShowFilters] = useState(false)
  
  const [filters, setFilters] = useState<FilterState>({
    searchQuery: '',
    startDate: '',
    endDate: '',
    selectedTopics: []
  })

  // Load entries and topics on component mount
  useEffect(() => {
    if (user && isOpen) {
      loadEntries()
      loadTopics()
    }
  }, [user, isOpen])

  const loadEntries = async () => {
    try {
      setLoading(true)
      if (!user) return
      
      const { data, error } = await supabase
        .from('journal_entries')
        .select(`
          *,
          topics:journal_entry_topics(
            topic:topics(*)
          )
        `)
        .eq('user_id', user.id)
        .order('entry_date', { ascending: false })
      
      if (error) throw error
      
      // Transform the data to include topics array
      const entriesWithTopics = data?.map(entry => ({
        ...entry,
        topics: entry.topics?.map((jt: any) => jt.topic) || []
      })) || []
      
      setEntries(entriesWithTopics)
    } catch (err) {
      console.error('Error loading entries:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadTopics = async () => {
    try {
      const { data, error } = await supabase
        .from('topics')
        .select('*')
        .order('name')
      
      if (error) throw error
      setAvailableTopics(data || [])
    } catch (err) {
      console.error('Error loading topics:', err)
    }
  }

  // Filter entries based on current filters
  const filteredEntries = useMemo(() => {
    return entries.filter(entry => {
      // Search filter
      if (filters.searchQuery) {
        const query = filters.searchQuery.toLowerCase()
        const matchesTitle = entry.title?.toLowerCase().includes(query)
        const matchesContent = entry.content?.toLowerCase().includes(query)
        if (!matchesTitle && !matchesContent) return false
      }

      // Date range filter
      if (filters.startDate && entry.entry_date < filters.startDate) return false
      if (filters.endDate && entry.entry_date > filters.endDate) return false

      // Topic filter
      if (filters.selectedTopics.length > 0) {
        const entryTopicIds = entry.topics?.map(t => t.id) || []
        const hasSelectedTopic = filters.selectedTopics.some(topicId => 
          entryTopicIds.includes(topicId)
        )
        if (!hasSelectedTopic) return false
      }

      return true
    })
  }, [entries, filters])

  const handleFilterChange = useCallback((key: keyof FilterState, value: any) => {
    setFilters(prev => ({ ...prev, [key]: value }))
  }, [])

  const toggleTopicFilter = useCallback((topicId: string) => {
    setFilters(prev => ({
      ...prev,
      selectedTopics: prev.selectedTopics.includes(topicId)
        ? prev.selectedTopics.filter(id => id !== topicId)
        : [...prev.selectedTopics, topicId]
    }))
  }, [])

  const clearFilters = useCallback(() => {
    setFilters({
      searchQuery: '',
      startDate: '',
      endDate: '',
      selectedTopics: []
    })
  }, [])

  const formatDate = useCallback((dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    })
  }, [])

  const getEntryPreview = useCallback((content: string, maxLength: number = 100) => {
    if (!content) return 'No content'
    return content.length > maxLength 
      ? content.substring(0, maxLength) + '...'
      : content
  }, [])

  // Memoize expensive calculations
  const entriesStats = useMemo(() => ({
    total: entries.length,
    filtered: filteredEntries.length,
    hasFilters: filters.searchQuery || filters.startDate || filters.endDate || filters.selectedTopics.length > 0
  }), [entries.length, filteredEntries.length, filters])

  if (!isOpen) return null

  return (
    <>
      {/* Overlay for mobile */}
      <div 
        className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
        onClick={onClose}
      />
      
      {/* Sidebar */}
      <div className="fixed left-0 top-0 h-full w-80 bg-white shadow-xl z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900 flex items-center">
            <BookOpen className="h-5 w-5 mr-2" />
            Journal Entries
          </h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-100 rounded-full transition-colors"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        </div>

        {/* Search and Filters */}
        <div className="p-4 border-b border-gray-200 space-y-3">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search entries..."
              value={filters.searchQuery}
              onChange={(e) => handleFilterChange('searchQuery', e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* Filter Toggle */}
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center text-sm text-blue-600 hover:text-blue-700 transition-colors"
          >
            <Filter className="h-4 w-4 mr-1" />
            {showFilters ? 'Hide Filters' : 'Show Filters'}
          </button>

          {/* Filters */}
          {showFilters && (
            <div className="space-y-3 pt-2">
              {/* Date Range */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    From
                  </label>
                  <input
                    type="date"
                    value={filters.startDate}
                    onChange={(e) => handleFilterChange('startDate', e.target.value)}
                    className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    To
                  </label>
                  <input
                    type="date"
                    value={filters.endDate}
                    onChange={(e) => handleFilterChange('endDate', e.target.value)}
                    className="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Topics Filter */}
              {availableTopics.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-2">
                    Filter by Topics
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {availableTopics.map(topic => (
                      <button
                        key={topic.id}
                        onClick={() => toggleTopicFilter(topic.id)}
                        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium transition-colors ${
                          filters.selectedTopics.includes(topic.id)
                            ? 'text-white'
                            : 'border-2 hover:bg-opacity-10'
                        }`}
                        style={{
                          backgroundColor: filters.selectedTopics.includes(topic.id) 
                            ? topic.color 
                            : 'transparent',
                          borderColor: topic.color,
                          color: filters.selectedTopics.includes(topic.id) 
                            ? 'white' 
                            : topic.color
                        }}
                      >
                        {topic.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Clear Filters */}
              <button
                onClick={clearFilters}
                className="text-xs text-gray-500 hover:text-gray-700 transition-colors"
              >
                Clear all filters
              </button>
            </div>
          )}
        </div>

        {/* Entries List */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center p-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="p-4 text-center text-gray-500">
              <BookOpen className="h-12 w-12 mx-auto mb-2 text-gray-300" />
              <p className="text-sm">
                {entries.length === 0 ? 'No entries yet' : 'No entries match your filters'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredEntries.map(entry => (
                <button
                  key={entry.id}
                  onClick={() => onEntrySelect(entry)}
                  className={`w-full text-left p-4 hover:bg-gray-50 transition-colors ${
                    currentEntryId === entry.id ? 'bg-blue-50 border-r-2 border-blue-500' : ''
                  }`}
                >
                  <div className="space-y-2">
                    {/* Date and Title */}
                    <div>
                      <div className="flex items-center text-xs text-gray-500 mb-1">
                        <Calendar className="h-3 w-3 mr-1" />
                        {formatDate(entry.entry_date)}
                      </div>
                      <h3 className="font-medium text-gray-900 line-clamp-1">
                        {entry.title || 'Untitled Entry'}
                      </h3>
                    </div>

                    {/* Content Preview */}
                    <p className="text-sm text-gray-600 line-clamp-2">
                      {getEntryPreview(entry.content)}
                    </p>

                    {/* Topics */}
                    {entry.topics && entry.topics.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {entry.topics.slice(0, 3).map(topic => (
                          <span
                            key={topic.id}
                            className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium text-white"
                            style={{ backgroundColor: topic.color }}
                          >
                            {topic.name}
                          </span>
                        ))}
                        {entry.topics.length > 3 && (
                          <span className="text-xs text-gray-500">
                            +{entry.topics.length - 3} more
                          </span>
                        )}
                      </div>
                    )}

                    {/* Mood indicator */}
                    <div className="flex items-center text-xs text-gray-500">
                      <span className="mr-1">Mood:</span>
                      <span className="font-medium">{entry.mood}/10</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Results count */}
        {!loading && (
          <div className="p-3 border-t border-gray-200 text-xs text-gray-500 text-center">
            {entriesStats.filtered} of {entriesStats.total} entries
          </div>
        )}
      </div>
    </>
  )
})

export default EntryListSidebar