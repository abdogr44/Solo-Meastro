import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useVoiceInput } from '../hooks/useVoiceInput'
import { supabase } from '../lib/supabase'
import type { JournalEntry, Topic } from '../lib/supabase'
import EntryListSidebar from '../components/EntryListSidebar'
import ExportModal from '../components/ExportModal'
import { 
  Mic, 
  MicOff, 
  Save, 
  LogOut, 
  Calendar, 
  BookOpen, 
  Heart, 
  Trophy, 
  AlertCircle, 
  Sparkles, 
  Target, 
  CheckCircle,
  Tag,
  X,
  Plus,
  Menu,
  Edit3,
  Download,
  BarChart3,
  Shield 
} from 'lucide-react'

const Journal = React.memo(function Journal() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const { 
    isListening, 
    transcript, 
    interimTranscript, 
    error: voiceError, 
    startListening, 
    stopListening, 
    resetTranscript 
  } = useVoiceInput()

  const [formData, setFormData] = useState({
    entry_date: new Date().toISOString().split('T')[0],
    title: '',
    content: '',
    mood: 5,
    accomplishment: '',
    challenge: '',
    gratitude: '',
    weekly_goal: '',
    habit_notes: ''
  })

  const [activeVoiceField, setActiveVoiceField] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const [error, setError] = useState('')
  
  // Topics state
  const [availableTopics, setAvailableTopics] = useState<Topic[]>([])
  const [selectedTopics, setSelectedTopics] = useState<Topic[]>([])
  const [newTopicName, setNewTopicName] = useState('')
  const [isAddingTopic, setIsAddingTopic] = useState(false)
  
  // Sidebar and entry management state
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [currentEntry, setCurrentEntry] = useState<JournalEntry | null>(null)
  const [isEditingEntry, setIsEditingEntry] = useState(false)
  
  // Export modal state
  const [isExportModalOpen, setIsExportModalOpen] = useState(false)
  
  // Journal entries state for export functionality
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([])

  // Load available topics and journal entries on component mount
  useEffect(() => {
    loadTopics()
    loadAndSetJournalEntries()
  }, [])

  // Handle entry selection from sidebar
  const handleEntrySelect = useCallback((entry: JournalEntry) => {
    setCurrentEntry(entry)
    setIsEditingEntry(true)
    
    // Populate form with selected entry data
    setFormData({
      entry_date: entry.entry_date,
      title: entry.title || '',
      content: entry.content || '',
      mood: entry.mood || 5,
      accomplishment: entry.accomplishment || '',
      challenge: entry.challenge || '',
      gratitude: entry.gratitude || '',
      weekly_goal: entry.weekly_goal || '',
      habit_notes: entry.habit_notes || ''
    })
    
    // Set selected topics
    setSelectedTopics(entry.topics || [])
    
    // Close sidebar on mobile
    if (window.innerWidth < 1024) {
      setIsSidebarOpen(false)
    }
  }, [])

  // Handle creating new entry
  const handleNewEntry = useCallback(() => {
    setCurrentEntry(null)
    setIsEditingEntry(false)
    
    // Reset form to today's date
    setFormData({
      entry_date: new Date().toISOString().split('T')[0],
      title: '',
      content: '',
      mood: 5,
      accomplishment: '',
      challenge: '',
      gratitude: '',
      weekly_goal: '',
      habit_notes: ''
    })
    setSelectedTopics([])
  }, [])

  // Update the active field with voice transcript
  useEffect(() => {
    if (transcript && activeVoiceField) {
      setFormData(prev => ({
        ...prev,
        [activeVoiceField]: prev[activeVoiceField as keyof typeof prev] + ' ' + transcript
      }))
      resetTranscript()
    }
  }, [transcript, activeVoiceField, resetTranscript])

  const loadTopics = useCallback(async () => {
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
  }, [])

  // Load journal entries with their topics
  const loadJournalEntries = async () => {
    try {
      if (!user) return []
      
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
      
      return entriesWithTopics
    } catch (err) {
      console.error('Error loading journal entries:', err)
      return []
    }
  }

  // Load journal entries and update state
  const loadAndSetJournalEntries = async () => {
    const entries = await loadJournalEntries()
    setJournalEntries(entries)
  }

  // Load a specific journal entry by date
  const loadEntryByDate = async (date: string) => {
    try {
      if (!user) return null
      
      const { data, error } = await supabase
        .from('journal_entries')
        .select(`
          *,
          topics:journal_entry_topics(
            topic:topics(*)
          )
        `)
        .eq('user_id', user.id)
        .eq('entry_date', date)
        .single()
      
      if (error) {
        if (error.code === 'PGRST116') {
          // No entry found for this date
          return null
        }
        throw error
      }
      
      // Transform the data to include topics array
      const entryWithTopics = {
        ...data,
        topics: data.topics?.map((jt: any) => jt.topic) || []
      }
      
      return entryWithTopics
    } catch (err) {
      console.error('Error loading entry by date:', err)
      return null
    }
  }

  // Update an existing journal entry with topics
  const updateJournalEntry = async (entryId: string, entryData: any, topics: Topic[]) => {
    try {
      // Update the journal entry
      const { error: updateError } = await supabase
        .from('journal_entries')
        .update(entryData)
        .eq('id', entryId)
      
      if (updateError) throw updateError
      
      // Delete existing topic relationships
      const { error: deleteError } = await supabase
        .from('journal_entry_topics')
        .delete()
        .eq('journal_entry_id', entryId)
      
      if (deleteError) throw deleteError
      
      // Insert new topic relationships
      if (topics.length > 0) {
        const topicRelations = topics.map(topic => ({
          journal_entry_id: entryId,
          topic_id: topic.id
        }))
        
        const { error: insertError } = await supabase
          .from('journal_entry_topics')
          .insert(topicRelations)
        
        if (insertError) throw insertError
      }
      
      return true
    } catch (err) {
      console.error('Error updating journal entry:', err)
      throw err
    }
  }

  const createTopic = async (name: string) => {
    try {
      const colors = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4', '#84CC16', '#F97316']
      const randomColor = colors[Math.floor(Math.random() * colors.length)]
      
      const { data, error } = await supabase
        .from('topics')
        .insert([{ name: name.trim(), color: randomColor }])
        .select()
        .single()
      
      if (error) throw error
      
      const newTopic = data as Topic
      setAvailableTopics(prev => [...prev, newTopic])
      setSelectedTopics(prev => [...prev, newTopic])
      return newTopic
    } catch (err) {
      console.error('Error creating topic:', err)
      throw err
    }
  }

  const handleAddTopic = useCallback(async () => {
    if (!newTopicName.trim()) return
    
    try {
      await createTopic(newTopicName)
      setNewTopicName('')
      setIsAddingTopic(false)
    } catch (err) {
      setError('Failed to create topic')
    }
  }, [newTopicName])

  const toggleTopicSelection = useCallback((topic: Topic) => {
    setSelectedTopics(prev => {
      const isSelected = prev.some(t => t.id === topic.id)
      if (isSelected) {
        return prev.filter(t => t.id !== topic.id)
      } else {
        return [...prev, topic]
      }
    })
  }, [])

  const removeSelectedTopic = useCallback((topicId: string) => {
    setSelectedTopics(prev => prev.filter(t => t.id !== topicId))
  }, [])

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: name === 'mood' ? parseInt(value) : value
    }))
  }, [])

  const handleVoiceToggle = useCallback((fieldName: string) => {
    if (isListening && activeVoiceField === fieldName) {
      stopListening()
      setActiveVoiceField(null)
    } else {
      if (isListening) {
        stopListening()
      }
      setActiveVoiceField(fieldName)
      startListening()
    }
  }, [isListening, activeVoiceField, stopListening, startListening])

  const handleSave = useCallback(async () => {
    if (!user) return
    
    setIsSaving(true)
    setError('')
    setSaveMessage('')
    
    try {
      let entryData
      
      if (isEditingEntry && currentEntry) {
        // Update existing entry
        const { data, error: entryError } = await supabase
          .from('journal_entries')
          .update({
            entry_date: formData.entry_date,
            title: formData.title,
            content: formData.content,
            mood: formData.mood,
            accomplishment: formData.accomplishment,
            challenge: formData.challenge,
            gratitude: formData.gratitude,
            weekly_goal: formData.weekly_goal,
            habit_notes: formData.habit_notes,
            updated_at: new Date().toISOString()
          })
          .eq('id', currentEntry.id)
          .select()
          .single()
        
        if (entryError) throw entryError
        entryData = data
        
        // Delete existing topic relationships
        await supabase
          .from('journal_entry_topics')
          .delete()
          .eq('journal_entry_id', currentEntry.id)
      } else {
        // Create new entry
        const { data, error: entryError } = await supabase
          .from('journal_entries')
          .insert({
            user_id: user.id,
            entry_date: formData.entry_date,
            title: formData.title,
            content: formData.content,
            mood: formData.mood,
            accomplishment: formData.accomplishment,
            challenge: formData.challenge,
            gratitude: formData.gratitude,
            weekly_goal: formData.weekly_goal,
            habit_notes: formData.habit_notes
          })
          .select()
          .single()
        
        if (entryError) throw entryError
        entryData = data
      }
      
      // Save topic relationships
      if (selectedTopics.length > 0 && entryData) {
        const topicRelations = selectedTopics.map(topic => ({
          journal_entry_id: entryData.id,
          topic_id: topic.id
        }))
        
        const { error: relationError } = await supabase
          .from('journal_entry_topics')
          .insert(topicRelations)
        
        if (relationError) throw relationError
      }
      
      setSaveMessage('Journal entry saved successfully!')
      
      // Refresh journal entries for export
      await loadAndSetJournalEntries()
      
      // Reset form for new entry
      if (!isEditingEntry) {
        setFormData({
          entry_date: new Date().toISOString().split('T')[0],
          title: '',
          content: '',
          mood: 5,
          accomplishment: '',
          challenge: '',
          gratitude: '',
          weekly_goal: '',
          habit_notes: ''
        })
        setSelectedTopics([])
      }
      
    } catch (err: any) {
      setError(err.message || 'Failed to save journal entry')
    } finally {
      setIsSaving(false)
    }
  }, [formData, selectedTopics, currentEntry, isEditingEntry, user])

  const handleSignOut = useCallback(async () => {
    try {
      await signOut()
      navigate('/login')
    } catch (err) {
      console.error('Error signing out:', err)
    }
  }, [signOut, navigate])

  const moodEmojis = ['😢', '😞', '😐', '😊', '😄']
  const getMoodEmoji = useCallback((mood: number) => {
    const index = Math.max(0, Math.min(4, Math.floor((mood - 1) / 2)))
    return moodEmojis[index]
  }, [])

  // Memoize filtered topics for better performance
  const filteredTopics = useMemo(() => {
    return availableTopics.filter(topic => 
      topic.name.toLowerCase().includes(newTopicName.toLowerCase())
    )
  }, [availableTopics, newTopicName])

  // Memoize mood display functions
  const moodDisplay = useMemo(() => ({
    emoji: getMoodEmoji(formData.mood),
    label: `${formData.mood}/10`
  }), [formData.mood, getMoodEmoji])

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 flex">
      {/* Sidebar */}
      <EntryListSidebar
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        onEntrySelect={handleEntrySelect}
        currentEntryId={currentEntry?.id}
      />
      
      {/* Main Content */}
      <div className={`flex-1 transition-all duration-300 ${isSidebarOpen ? 'lg:ml-80' : ''}`}>
        {/* Header */}
        <div className="bg-white/80 backdrop-blur-sm border-b border-gray-200 sticky top-0 z-10">
          <div className="max-w-4xl mx-auto px-4 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors lg:hidden"
                >
                  <Menu className="h-5 w-5 text-gray-600" />
                </button>
                <button
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  className="hidden lg:flex p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <Menu className="h-5 w-5 text-gray-600" />
                </button>
                <div className="p-2 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg">
                  <BookOpen className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">Personal Journal</h1>
                  <p className="text-sm text-gray-600">
                    {isEditingEntry ? 'Edit your entry' : 'Capture your thoughts and reflections'}
                  </p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                {isEditingEntry && (
                  <button
                    onClick={handleNewEntry}
                    className="flex items-center space-x-2 px-3 py-2 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    <span className="hidden sm:inline">New Entry</span>
                  </button>
                )}
                <button
                  onClick={() => navigate('/dashboard')}
                  className="flex items-center space-x-2 px-3 py-2 text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded-lg transition-colors"
                >
                  <BarChart3 className="h-4 w-4" />
                  <span className="hidden sm:inline">Dashboard</span>
                </button>
                <button
                  onClick={() => setIsExportModalOpen(true)}
                  className="flex items-center space-x-2 px-3 py-2 text-green-600 hover:text-green-700 hover:bg-green-50 rounded-lg transition-colors"
                >
                  <Download className="h-4 w-4" />
                  <span className="hidden sm:inline">Export</span>
                </button>
                <button
                  onClick={() => navigate('/security')}
                  className="flex items-center space-x-2 px-3 py-2 text-orange-600 hover:text-orange-700 hover:bg-orange-50 rounded-lg transition-colors"
                >
                  <Shield className="h-4 w-4" />
                  <span className="hidden sm:inline">Security</span>
                </button>
                <button
                  onClick={handleSignOut}
                  className="flex items-center space-x-2 px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Main Content */}
        <main className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-white rounded-2xl shadow-lg p-8">
          <div className="mb-8">
            <h2 className="text-3xl font-bold text-gray-900 mb-2">Today's Entry</h2>
            <p className="text-gray-600">Capture your thoughts, feelings, and experiences</p>
          </div>

          {/* Messages */}
          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}
          {saveMessage && (
            <div className="mb-6 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg">
              {saveMessage}
            </div>
          )}
          {voiceError && (
            <div className="mb-6 bg-yellow-50 border border-yellow-200 text-yellow-700 px-4 py-3 rounded-lg">
              Voice recognition error: {voiceError}
            </div>
          )}

          <form className="space-y-8">
            {/* Date and Title Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Calendar className="inline h-4 w-4 mr-2" />
                  Date
                </label>
                <input
                  type="date"
                  name="entry_date"
                  value={formData.entry_date}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Title
                </label>
                <div className="relative">
                  <input
                    type="text"
                    name="title"
                    value={formData.title}
                    onChange={handleInputChange}
                    placeholder="Give your entry a title..."
                    className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => handleVoiceToggle('title')}
                    className={`absolute right-3 top-1/2 transform -translate-y-1/2 p-1 rounded-full transition-colors ${
                      isListening && activeVoiceField === 'title'
                        ? 'text-red-600 bg-red-50'
                        : 'text-gray-400 hover:text-blue-600'
                    }`}
                  >
                    {isListening && activeVoiceField === 'title' ? (
                      <MicOff className="h-5 w-5" />
                    ) : (
                      <Mic className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Main Content */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <BookOpen className="inline h-4 w-4 mr-2" />
                Journal Content
              </label>
              <div className="relative">
                <textarea
                  name="content"
                  value={formData.content + (isListening && activeVoiceField === 'content' ? ' ' + interimTranscript : '')}
                  onChange={handleInputChange}
                  placeholder="What's on your mind today? Share your thoughts, experiences, and reflections..."
                  rows={8}
                  className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                />
                <button
                  type="button"
                  onClick={() => handleVoiceToggle('content')}
                  className={`absolute right-3 top-3 p-1 rounded-full transition-colors ${
                    isListening && activeVoiceField === 'content'
                      ? 'text-red-600 bg-red-50'
                      : 'text-gray-400 hover:text-blue-600'
                  }`}
                >
                  {isListening && activeVoiceField === 'content' ? (
                    <MicOff className="h-5 w-5" />
                  ) : (
                    <Mic className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            {/* Topics Section */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Tag className="inline h-4 w-4 mr-2" />
                Topics
              </label>
              
              {/* Selected Topics */}
              {selectedTopics.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-3">
                  {selectedTopics.map(topic => (
                    <span
                      key={topic.id}
                      className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium text-white"
                      style={{ backgroundColor: topic.color }}
                    >
                      {topic.name}
                      <button
                        type="button"
                        onClick={() => removeSelectedTopic(topic.id)}
                        className="ml-2 hover:bg-black hover:bg-opacity-20 rounded-full p-0.5"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              
              {/* Available Topics */}
              <div className="space-y-3">
                {availableTopics.length > 0 && (
                  <div>
                    <p className="text-sm text-gray-600 mb-2">Select from existing topics:</p>
                    <div className="flex flex-wrap gap-2">
                      {availableTopics
                        .filter(topic => !selectedTopics.some(selected => selected.id === topic.id))
                        .map(topic => (
                          <button
                            key={topic.id}
                            type="button"
                            onClick={() => toggleTopicSelection(topic)}
                            className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium border-2 hover:bg-opacity-10 transition-colors"
                            style={{ 
                              borderColor: topic.color, 
                              color: topic.color,
                              backgroundColor: 'transparent'
                            }}
                          >
                            {topic.name}
                          </button>
                        ))
                      }
                    </div>
                  </div>
                )}
                
                {/* Add New Topic */}
                <div>
                  {!isAddingTopic ? (
                    <button
                      type="button"
                      onClick={() => setIsAddingTopic(true)}
                      className="inline-flex items-center px-3 py-2 text-sm text-blue-600 hover:text-blue-700 transition-colors"
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Add new topic
                    </button>
                  ) : (
                    <div className="flex items-center space-x-2">
                      <input
                        type="text"
                        value={newTopicName}
                        onChange={(e) => setNewTopicName(e.target.value)}
                        placeholder="Enter topic name..."
                        className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        onKeyPress={(e) => e.key === 'Enter' && handleAddTopic()}
                      />
                      <button
                        type="button"
                        onClick={handleAddTopic}
                        className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingTopic(false)
                          setNewTopicName('')
                        }}
                        className="px-3 py-2 text-gray-600 hover:text-gray-800 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Mood Slider */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Heart className="inline h-4 w-4 mr-2" />
                Mood (1-10) {getMoodEmoji(formData.mood)}
              </label>
              <div className="flex items-center space-x-4">
                <span className="text-sm text-gray-500">1</span>
                <input
                  type="range"
                  name="mood"
                  min="1"
                  max="10"
                  value={formData.mood}
                  onChange={handleInputChange}
                  className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer slider"
                />
                <span className="text-sm text-gray-500">10</span>
                <span className="text-lg font-semibold text-blue-600 min-w-[2rem] text-center">
                  {formData.mood}
                </span>
              </div>
            </div>

            {/* Reflection Fields Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Trophy className="inline h-4 w-4 mr-2" />
                  Today's Accomplishment
                </label>
                <div className="relative">
                  <textarea
                    name="accomplishment"
                    value={formData.accomplishment + (isListening && activeVoiceField === 'accomplishment' ? ' ' + interimTranscript : '')}
                    onChange={handleInputChange}
                    placeholder="What did you achieve today?"
                    rows={3}
                    className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleVoiceToggle('accomplishment')}
                    className={`absolute right-3 top-3 p-1 rounded-full transition-colors ${
                      isListening && activeVoiceField === 'accomplishment'
                        ? 'text-red-600 bg-red-50'
                        : 'text-gray-400 hover:text-blue-600'
                    }`}
                  >
                    {isListening && activeVoiceField === 'accomplishment' ? (
                      <MicOff className="h-5 w-5" />
                    ) : (
                      <Mic className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <AlertCircle className="inline h-4 w-4 mr-2" />
                  Today's Challenge
                </label>
                <div className="relative">
                  <textarea
                    name="challenge"
                    value={formData.challenge + (isListening && activeVoiceField === 'challenge' ? ' ' + interimTranscript : '')}
                    onChange={handleInputChange}
                    placeholder="What challenged you today?"
                    rows={3}
                    className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleVoiceToggle('challenge')}
                    className={`absolute right-3 top-3 p-1 rounded-full transition-colors ${
                      isListening && activeVoiceField === 'challenge'
                        ? 'text-red-600 bg-red-50'
                        : 'text-gray-400 hover:text-blue-600'
                    }`}
                  >
                    {isListening && activeVoiceField === 'challenge' ? (
                      <MicOff className="h-5 w-5" />
                    ) : (
                      <Mic className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Sparkles className="inline h-4 w-4 mr-2" />
                  Gratitude
                </label>
                <div className="relative">
                  <textarea
                    name="gratitude"
                    value={formData.gratitude + (isListening && activeVoiceField === 'gratitude' ? ' ' + interimTranscript : '')}
                    onChange={handleInputChange}
                    placeholder="What are you grateful for?"
                    rows={3}
                    className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleVoiceToggle('gratitude')}
                    className={`absolute right-3 top-3 p-1 rounded-full transition-colors ${
                      isListening && activeVoiceField === 'gratitude'
                        ? 'text-red-600 bg-red-50'
                        : 'text-gray-400 hover:text-blue-600'
                    }`}
                  >
                    {isListening && activeVoiceField === 'gratitude' ? (
                      <MicOff className="h-5 w-5" />
                    ) : (
                      <Mic className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Target className="inline h-4 w-4 mr-2" />
                  Weekly Goal
                </label>
                <div className="relative">
                  <textarea
                    name="weekly_goal"
                    value={formData.weekly_goal + (isListening && activeVoiceField === 'weekly_goal' ? ' ' + interimTranscript : '')}
                    onChange={handleInputChange}
                    placeholder="What's your goal for this week?"
                    rows={3}
                    className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleVoiceToggle('weekly_goal')}
                    className={`absolute right-3 top-3 p-1 rounded-full transition-colors ${
                      isListening && activeVoiceField === 'weekly_goal'
                        ? 'text-red-600 bg-red-50'
                        : 'text-gray-400 hover:text-blue-600'
                    }`}
                  >
                    {isListening && activeVoiceField === 'weekly_goal' ? (
                      <MicOff className="h-5 w-5" />
                    ) : (
                      <Mic className="h-5 w-5" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Habit Notes */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <CheckCircle className="inline h-4 w-4 mr-2" />
                Habit Notes
              </label>
              <div className="relative">
                <textarea
                  name="habit_notes"
                  value={formData.habit_notes + (isListening && activeVoiceField === 'habit_notes' ? ' ' + interimTranscript : '')}
                  onChange={handleInputChange}
                  placeholder="Track your habits, routines, or patterns..."
                  rows={4}
                  className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                />
                <button
                  type="button"
                  onClick={() => handleVoiceToggle('habit_notes')}
                  className={`absolute right-3 top-3 p-1 rounded-full transition-colors ${
                    isListening && activeVoiceField === 'habit_notes'
                      ? 'text-red-600 bg-red-50'
                      : 'text-gray-400 hover:text-blue-600'
                  }`}
                >
                  {isListening && activeVoiceField === 'habit_notes' ? (
                    <MicOff className="h-5 w-5" />
                  ) : (
                    <Mic className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            {/* Save Button */}
            <div className="flex justify-end pt-6">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="flex items-center space-x-2 px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {isSaving ? (
                  <>
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                    <span>{isEditingEntry ? 'Updating...' : 'Saving...'}</span>
                  </>
                ) : (
                  <>
                    {isEditingEntry ? <Edit3 className="h-5 w-5" /> : <Save className="h-5 w-5" />}
                    <span>{isEditingEntry ? 'Update Entry' : 'Save Entry'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
        </main>
      </div>
      
      {/* Export Modal */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        entries={journalEntries}
        availableTopics={availableTopics}
      />
    </div>
  )
})

export default Journal