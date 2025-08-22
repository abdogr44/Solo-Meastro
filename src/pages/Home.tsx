import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'

export default function Home() {
  const { user, loading } = useAuth()
  const [hasExistingUsers, setHasExistingUsers] = useState<boolean | null>(null)
  const [checkingUsers, setCheckingUsers] = useState(true)

  useEffect(() => {
    const checkForExistingUsers = async () => {
      try {
        // Check if there are any users in the auth.users table
        // We'll use a simple approach by trying to get the current session
        // and checking if any users have been created before
        const { data, error } = await supabase.auth.getSession()
        
        // For simplicity, we'll check if there's a stored flag in localStorage
        // indicating that setup has been completed
        const setupCompleted = localStorage.getItem('journal_setup_completed')
        setHasExistingUsers(setupCompleted === 'true')
      } catch (error) {
        console.error('Error checking for existing users:', error)
        setHasExistingUsers(false)
      } finally {
        setCheckingUsers(false)
      }
    }

    if (!loading) {
      checkForExistingUsers()
    }
  }, [loading])

  if (loading || checkingUsers) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  // If user is already authenticated, go to journal
  if (user) {
    return <Navigate to="/journal" replace />
  }

  // If no existing users, go to setup
  if (!hasExistingUsers) {
    return <Navigate to="/setup" replace />
  }

  // If existing users but not authenticated, go to login
  return <Navigate to="/login" replace />
}