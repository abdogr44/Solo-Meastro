import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'
import type { JournalEntry, Topic } from './supabase'

// Export options interface
export interface ExportOptions {
  format: 'pdf' | 'json'
  entries: JournalEntry[]
  dateRange?: {
    start: string
    end: string
  }
  topics?: Topic[]
  includeTopics?: boolean
}

// Format date for display
const formatDate = (dateString: string): string => {
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })
}

// Generate filename with timestamp
const generateFilename = (prefix: string, extension: string): string => {
  const timestamp = new Date().toISOString().split('T')[0]
  return `${prefix}_${timestamp}.${extension}`
}

// Export entries as JSON
export const exportToJSON = async (options: ExportOptions): Promise<void> => {
  try {
    const exportData = {
      exportDate: new Date().toISOString(),
      totalEntries: options.entries.length,
      dateRange: options.dateRange,
      entries: options.entries.map(entry => ({
        ...entry,
        topics: options.includeTopics ? entry.topics : undefined
      }))
    }

    const jsonString = JSON.stringify(exportData, null, 2)
    const blob = new Blob([jsonString], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    
    const link = document.createElement('a')
    link.href = url
    link.download = generateFilename('journal_backup', 'json')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  } catch (error) {
    console.error('Error exporting to JSON:', error)
    throw new Error('Failed to export journal entries as JSON')
  }
}

// Export entries as PDF
export const exportToPDF = async (options: ExportOptions): Promise<void> => {
  try {
    const pdf = new jsPDF()
    const pageWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()
    const margin = 20
    const lineHeight = 7
    let yPosition = margin

    // Add title
    pdf.setFontSize(20)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Personal Journal Export', margin, yPosition)
    yPosition += lineHeight * 2

    // Add export info
    pdf.setFontSize(10)
    pdf.setFont('helvetica', 'normal')
    pdf.text(`Export Date: ${formatDate(new Date().toISOString())}`, margin, yPosition)
    yPosition += lineHeight
    pdf.text(`Total Entries: ${options.entries.length}`, margin, yPosition)
    yPosition += lineHeight * 2

    // Add date range if specified
    if (options.dateRange) {
      pdf.text(`Date Range: ${formatDate(options.dateRange.start)} - ${formatDate(options.dateRange.end)}`, margin, yPosition)
      yPosition += lineHeight * 2
    }

    // Process each entry
    for (let i = 0; i < options.entries.length; i++) {
      const entry = options.entries[i]
      
      // Check if we need a new page
      if (yPosition > pageHeight - 60) {
        pdf.addPage()
        yPosition = margin
      }

      // Entry header
      pdf.setFontSize(14)
      pdf.setFont('helvetica', 'bold')
      const entryTitle = entry.title || `Entry ${i + 1}`
      pdf.text(entryTitle, margin, yPosition)
      yPosition += lineHeight

      // Entry date
      pdf.setFontSize(10)
      pdf.setFont('helvetica', 'normal')
      pdf.text(`Date: ${formatDate(entry.entry_date)}`, margin, yPosition)
      yPosition += lineHeight

      // Mood if available
      if (entry.mood !== undefined) {
        pdf.text(`Mood: ${entry.mood}/10`, margin, yPosition)
        yPosition += lineHeight
      }

      // Topics if available and included
      if (options.includeTopics && entry.topics && entry.topics.length > 0) {
        const topicsText = `Topics: ${entry.topics.map(t => t.name).join(', ')}`
        pdf.text(topicsText, margin, yPosition)
        yPosition += lineHeight
      }

      yPosition += lineHeight / 2

      // Content sections
      const sections = [
        { label: 'Content', value: entry.content },
        { label: 'Accomplishment', value: entry.accomplishment },
        { label: 'Challenge', value: entry.challenge },
        { label: 'Gratitude', value: entry.gratitude },
        { label: 'Weekly Goal', value: entry.weekly_goal },
        { label: 'Habit Notes', value: entry.habit_notes }
      ]

      for (const section of sections) {
        if (section.value && section.value.trim()) {
          // Check if we need a new page
          if (yPosition > pageHeight - 40) {
            pdf.addPage()
            yPosition = margin
          }

          pdf.setFont('helvetica', 'bold')
          pdf.text(`${section.label}:`, margin, yPosition)
          yPosition += lineHeight

          pdf.setFont('helvetica', 'normal')
          const lines = pdf.splitTextToSize(section.value, pageWidth - 2 * margin)
          
          for (const line of lines) {
            if (yPosition > pageHeight - 20) {
              pdf.addPage()
              yPosition = margin
            }
            pdf.text(line, margin, yPosition)
            yPosition += lineHeight
          }
          yPosition += lineHeight / 2
        }
      }

      // Add separator between entries
      if (i < options.entries.length - 1) {
        yPosition += lineHeight
        pdf.setDrawColor(200, 200, 200)
        pdf.line(margin, yPosition, pageWidth - margin, yPosition)
        yPosition += lineHeight * 2
      }
    }

    // Save the PDF
    pdf.save(generateFilename('journal_export', 'pdf'))
  } catch (error) {
    console.error('Error exporting to PDF:', error)
    throw new Error('Failed to export journal entries as PDF')
  }
}

// Filter entries by date range
export const filterEntriesByDateRange = (
  entries: JournalEntry[],
  startDate: string,
  endDate: string
): JournalEntry[] => {
  return entries.filter(entry => {
    const entryDate = new Date(entry.entry_date)
    const start = new Date(startDate)
    const end = new Date(endDate)
    return entryDate >= start && entryDate <= end
  })
}

// Filter entries by topics
export const filterEntriesByTopics = (
  entries: JournalEntry[],
  topicIds: string[]
): JournalEntry[] => {
  if (topicIds.length === 0) return entries
  
  return entries.filter(entry => {
    if (!entry.topics || entry.topics.length === 0) return false
    return entry.topics.some(topic => topicIds.includes(topic.id))
  })
}

// Get entries summary for export preview
export const getExportSummary = (entries: JournalEntry[]) => {
  const totalEntries = entries.length
  const dateRange = entries.length > 0 ? {
    start: entries[entries.length - 1]?.entry_date,
    end: entries[0]?.entry_date
  } : null
  
  const topicsCount = new Set(
    entries.flatMap(entry => entry.topics?.map(t => t.id) || [])
  ).size

  return {
    totalEntries,
    dateRange,
    topicsCount
  }
}