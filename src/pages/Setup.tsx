import { useState } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useSecurityContext } from '../components/SecurityProvider'
import SecureInput from '../components/SecureInput'
import { User } from 'lucide-react'

export default function Setup() {
  const { user, signUp, loading } = useAuth()
  const { checkRateLimit, logSecurityEvent } = useSecurityContext()
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: ''
  })
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Redirect if already authenticated
  if (user) {
    return <Navigate to="/journal" replace />
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsSubmitting(true)

    // Rate limiting check
    if (!checkRateLimit('signup', 5)) { // 5 attempts per default window
      logSecurityEvent('SIGNUP_RATE_LIMIT_EXCEEDED', {
        email: formData.email,
        timestamp: new Date().toISOString()
      })
      setError('Too many signup attempts. Please try again later.')
      setIsSubmitting(false)
      return
    }

    // Validation
    if (!formData.email || !formData.password || !formData.confirmPassword) {
      setError('All fields are required')
      setIsSubmitting(false)
      return
    }

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match')
      setIsSubmitting(false)
      return
    }

    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters long')
      setIsSubmitting(false)
      return
    }

    try {
      logSecurityEvent('SIGNUP_ATTEMPT', {
        email: formData.email,
        timestamp: new Date().toISOString()
      })

      await signUp(formData.email, formData.password)
      
      logSecurityEvent('SIGNUP_SUCCESS', {
        email: formData.email,
        timestamp: new Date().toISOString()
      })

      // Mark setup as completed
      localStorage.setItem('journal_setup_completed', 'true')
      // User will be redirected automatically by the auth context
    } catch (err: any) {
      logSecurityEvent('SIGNUP_FAILED', {
        email: formData.email,
        error: err.message,
        timestamp: new Date().toISOString()
      })
      setError(err.message || 'Failed to create account')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEmailChange = (value: string) => {
    setFormData({
      ...formData,
      email: value
    })
  }

  const handlePasswordChange = (value: string) => {
    setFormData({
      ...formData,
      password: value
    })
  }

  const handleConfirmPasswordChange = (value: string) => {
    setFormData({
      ...formData,
      confirmPassword: value
    })
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-8">
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <div className="text-center mb-8">
            <div className="mx-auto h-16 w-16 bg-blue-600 rounded-full flex items-center justify-center mb-4">
              <User className="h-8 w-8 text-white" />
            </div>
            <h2 className="text-3xl font-bold text-gray-900 mb-2">Welcome to Your Journal</h2>
            <p className="text-gray-600">Create your account to start journaling</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {error}
              </div>
            )}

            <SecureInput
              id="email"
              type="email"
              label="Email Address"
              value={formData.email}
              onChange={handleEmailChange}
              validationType="email"
              placeholder="Enter your email"
              required
              autoComplete="email"
              className="py-3"
            />

            <SecureInput
              id="password"
              type="password"
              label="Password"
              value={formData.password}
              onChange={handlePasswordChange}
              validationType="password"
              placeholder="Create a password"
              required
              autoComplete="new-password"
              className="py-3"
            />

            <SecureInput
              id="confirmPassword"
              type="password"
              label="Confirm Password"
              value={formData.confirmPassword}
              onChange={handleConfirmPasswordChange}
              validationType="password"
              placeholder="Confirm your password"
              required
              autoComplete="new-password"
              className="py-3"
              showValidation={false}
            />

            <button
              type="submit"
              disabled={isSubmitting || loading}
              className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {isSubmitting ? (
                <div className="flex items-center">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                  Creating Account...
                </div>
              ) : (
                'Create Account'
              )}
            </button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-gray-600">
              Already have an account?{' '}
              <Link to="/login" className="font-medium text-blue-600 hover:text-blue-500 transition-colors">
                Sign in here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}