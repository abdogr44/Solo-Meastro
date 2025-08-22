import { useState, useEffect } from 'react'
import { X, Download, FileText, Database, Calendar, Tag, AlertCircle, CheckCircle } from 'lucide-react'
import type { JournalEntry, Topic } from '../lib/supabase'
import { 
  exportToPDF, 
  exportToJSON, 
  filterEntriesByDateRange, 
  filterEntriesByTopics, 
  getExportSummary,
  type ExportOptions 
} from '../lib/exportUtils'

interface ExportModalProps {
  isOpen: boolean
  onClose: () => void
  entries: JournalEntry[]
  availableTopics: Topic[]
}

type ExportFormat = 'pdf' | 'json'
type ExportScope = 'all' | 'dateRange' | 'topics'

export default function ExportModal({ isOpen, onClose, entries, availableTopics }: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>('pdf')
  const [scope, setScope] = useState<ExportScope>('all')
  const [dateRange, setDateRange] = useState({
    start: '',
    end: ''
  })
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([])
  const [includeTopics, setIncludeTopics] = useState(true)
  const [isExporting, setIsExporting] = useState(false)
  const [exportStatus, setExportStatus] = useState<{
    type: 'success' | 'error' | null
    message: string
  }>({ type: null, message: '' })

  // Set default date range to last 30 days
  useEffect(() => {
    if (isOpen && entries.length > 0) {
      const today = new Date()
      const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000)
      
      setDateRange({
        start: thirtyDaysAgo.toISOString().split('T')[0],
        end: today.toISOString().split('T')[0]
      })
    }
  }, [isOpen, entries])

  // Get filtered entries based on current selection
  const getFilteredEntries = (): JournalEntry[] => {
    let filteredEntries = [...entries]

    if (scope === 'dateRange' && dateRange.start && dateRange.end) {
      filteredEntries = filterEntriesByDateRange(filteredEntries, dateRange.start, dateRange.end)
    } else if (scope === 'topics' && selectedTopicIds.length > 0) {
      filteredEntries = filterEntriesByTopics(filteredEntries, selectedTopicIds)
    }

    return filteredEntries
  }

  const filteredEntries = getFilteredEntries()
  const summary = getExportSummary(filteredEntries)

  const handleTopicToggle = (topicId: string) => {
    setSelectedTopicIds(prev => 
      prev.includes(topicId) 
        ? prev.filter(id => id !== topicId)
        : [...prev, topicId]
    )
  }

  const handleExport = async () => {
    if (filteredEntries.length === 0) {
      setExportStatus({
        type: 'error',
        message: 'No entries to export with current filters'
      })
      return
    }

    setIsExporting(true)
    setExportStatus({ type: null, message: '' })

    try {
      const exportOptions: ExportOptions = {
        format,
        entries: filteredEntries,
        dateRange: scope === 'dateRange' ? dateRange : undefined,
        topics: scope === 'topics' ? availableTopics.filter(t => selectedTopicIds.includes(t.id)) : undefined,
        includeTopics
      }

      if (format === 'pdf') {
        await exportToPDF(exportOptions)
      } else {
        await exportToJSON(exportOptions)
      }

      setExportStatus({
        type: 'success',
        message: `Successfully exported ${filteredEntries.length} entries as ${format.toUpperCase()}`
      })

      // Auto-close after successful export
      setTimeout(() => {
        onClose()
      }, 2000)
    } catch (error) {
      console.error('Export error:', error)
      setExportStatus({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to export entries'
      })
    } finally {
      setIsExporting(false)
    }
  }

  const resetModal = () => {
    setFormat('pdf')
    setScope('all')
    setSelectedTopicIds([])
    setIncludeTopics(true)
    setExportStatus({ type: null, message: '' })
  }

  const handleClose = () => {
    resetModal()
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b">
          <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            <Download className="w-5 h-5" />
            Export Journal Entries
          </h2>
          <button
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Export Format */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Export Format
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setFormat('pdf')}
                className={`p-4 border rounded-lg flex items-center gap-3 transition-colors ${
                  format === 'pdf'
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <FileText className="w-5 h-5" />
                <div className="text-left">
                  <div className="font-medium">PDF Document</div>
                  <div className="text-sm text-gray-500">Formatted for reading</div>
                </div>
              </button>
              <button
                onClick={() => setFormat('json')}
                className={`p-4 border rounded-lg flex items-center gap-3 transition-colors ${
                  format === 'json'
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <Database className="w-5 h-5" />
                <div className="text-left">
                  <div className="font-medium">JSON Backup</div>
                  <div className="text-sm text-gray-500">Complete data backup</div>
                </div>
              </button>
            </div>
          </div>

          {/* Export Scope */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              What to Export
            </label>
            <div className="space-y-3">
              <label className="flex items-center">
                <input
                  type="radio"
                  name="scope"
                  value="all"
                  checked={scope === 'all'}
                  onChange={(e) => setScope(e.target.value as ExportScope)}
                  className="mr-3"
                />
                <span>All entries ({entries.length} total)</span>
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  name="scope"
                  value="dateRange"
                  checked={scope === 'dateRange'}
                  onChange={(e) => setScope(e.target.value as ExportScope)}
                  className="mr-3"
                />
                <span className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Date range
                </span>
              </label>
              <label className="flex items-center">
                <input
                  type="radio"
                  name="scope"
                  value="topics"
                  checked={scope === 'topics'}
                  onChange={(e) => setScope(e.target.value as ExportScope)}
                  className="mr-3"
                />
                <span className="flex items-center gap-2">
                  <Tag className="w-4 h-4" />
                  Specific topics
                </span>
              </label>
            </div>
          </div>

          {/* Date Range Selection */}
          {scope === 'dateRange' && (
            <div className="bg-gray-50 p-4 rounded-lg">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={dateRange.start}
                    onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={dateRange.end}
                    onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Topic Selection */}
          {scope === 'topics' && (
            <div className="bg-gray-50 p-4 rounded-lg">
              <div className="mb-3">
                <span className="text-sm font-medium text-gray-700">Select Topics:</span>
              </div>
              <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
                {availableTopics.map(topic => (
                  <button
                    key={topic.id}
                    onClick={() => handleTopicToggle(topic.id)}
                    className={`px-3 py-1 rounded-full text-sm transition-colors ${
                      selectedTopicIds.includes(topic.id)
                        ? 'bg-blue-500 text-white'
                        : 'bg-white border border-gray-300 text-gray-700 hover:border-gray-400'
                    }`}
                  >
                    {topic.name}
                  </button>
                ))}
              </div>
              {selectedTopicIds.length === 0 && (
                <p className="text-sm text-gray-500 mt-2">Please select at least one topic</p>
              )}
            </div>
          )}

          {/* Include Topics Option */}
          <div className="flex items-center">
            <input
              type="checkbox"
              id="includeTopics"
              checked={includeTopics}
              onChange={(e) => setIncludeTopics(e.target.checked)}
              className="mr-3"
            />
            <label htmlFor="includeTopics" className="text-sm text-gray-700">
              Include topic information in export
            </label>
          </div>

          {/* Export Summary */}
          <div className="bg-blue-50 p-4 rounded-lg">
            <h3 className="font-medium text-blue-900 mb-2">Export Preview</h3>
            <div className="text-sm text-blue-800 space-y-1">
              <p>• {summary.totalEntries} entries will be exported</p>
              {summary.dateRange && (
                <p>• Date range: {new Date(summary.dateRange.start).toLocaleDateString()} - {new Date(summary.dateRange.end).toLocaleDateString()}</p>
              )}
              {includeTopics && summary.topicsCount > 0 && (
                <p>• {summary.topicsCount} unique topics included</p>
              )}
            </div>
          </div>

          {/* Status Messages */}
          {exportStatus.type && (
            <div className={`p-4 rounded-lg flex items-center gap-2 ${
              exportStatus.type === 'success' 
                ? 'bg-green-50 text-green-800 border border-green-200'
                : 'bg-red-50 text-red-800 border border-red-200'
            }`}>
              {exportStatus.type === 'success' ? (
                <CheckCircle className="w-5 h-5" />
              ) : (
                <AlertCircle className="w-5 h-5" />
              )}
              <span className="text-sm">{exportStatus.message}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t bg-gray-50">
          <button
            onClick={handleClose}
            className="px-4 py-2 text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
            disabled={isExporting}
          >
            Cancel
          </button>
          <button
            onClick={handleExport}
            disabled={isExporting || filteredEntries.length === 0 || (scope === 'topics' && selectedTopicIds.length === 0)}
            className="px-6 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
          >
            {isExporting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Exporting...
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Export {format.toUpperCase()}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}