import { useState } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { BookOpen } from 'lucide-react'
import { useSecurityContext } from '../components/SecurityProvider'
import SecureInput from '../components/SecureInput'
import PasswordResetRequest from '../components/PasswordResetRequest'
import TwoFactorVerification from '../components/TwoFactorVerification'

export default function Login() {
  const { user, signIn, loading } = useAuth()
  const { checkRateLimit, logSecurityEvent } = useSecurityContext()
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  })
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showPasswordReset, setShowPasswordReset] = useState(false)
  const [show2FA, setShow2FA] = useState(false)

  // Redirect if already authenticated
  if (user) {
    return <Navigate to="/journal" replace />
  }

  // Show password reset form if requested
  if (showPasswordReset) {
    return <PasswordResetRequest onBack={() => setShowPasswordReset(false)} />
  }

  // Show 2FA verification if required
  if (show2FA) {
    return (
      <TwoFactorVerification 
        email={formData.email} 
        password={formData.password}
        onBack={() => setShow2FA(false)}
        onSuccess={() => {/* User will be redirected automatically by auth context */}}
      />
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsSubmitting(true)

    // Rate limiting check
    const rateLimitKey = `login_${formData.email}`
    if (!checkRateLimit(rateLimitKey, 5)) {
      setError('Too many login attempts. Please try again in 15 minutes.')
      setIsSubmitting(false)
      logSecurityEvent('LOGIN_RATE_LIMIT_EXCEEDED', {
        email: formData.email,
        timestamp: new Date().toISOString()
      })
      return
    }

    // Validation
    if (!formData.email || !formData.password) {
      setError('Email and password are required')
      setIsSubmitting(false)
      return
    }

    try {
      logSecurityEvent('LOGIN_ATTEMPT', {
        email: formData.email,
        timestamp: new Date().toISOString()
      })

      const { error, requires2FA } = await signIn(formData.email, formData.password)
      
      if (error) {
        setError(error.message)
        logSecurityEvent('LOGIN_FAILED', {
          email: formData.email,
          error: error.message,
          timestamp: new Date().toISOString()
        })
      } else if (requires2FA) {
        setShow2FA(true)
        logSecurityEvent('LOGIN_2FA_REQUIRED', {
          email: formData.email,
          timestamp: new Date().toISOString()
        })
      } else {
        logSecurityEvent('LOGIN_SUCCESS', {
          email: formData.email,
          timestamp: new Date().toISOString()
        })
      }
      // User will be redirected automatically by the auth context if no 2FA required
    } catch (err: any) {
      setError(err.message || 'Failed to sign in')
      logSecurityEvent('LOGIN_ERROR', {
        email: formData.email,
        error: err.message,
        timestamp: new Date().toISOString()
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEmailChange = (value: string) => {
    setFormData({ ...formData, email: value })
  }

  const handlePasswordChange = (value: string) => {
    setFormData({ ...formData, password: value })
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full space-y-8">
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <div className="text-center mb-8">
            <div className="mx-auto h-16 w-16 bg-blue-600 rounded-full flex items-center justify-center mb-4">
              <BookOpen className="h-8 w-8 text-white" />
            </div>
            <h2 className="text-3xl font-bold text-gray-900 mb-2">Welcome Back</h2>
            <p className="text-gray-600">Sign in to continue your journaling journey</p>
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
              placeholder="Enter your password"
              required
              autoComplete="current-password"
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
                  Signing In...
                </div>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <div className="mt-6 text-center space-y-3">
            <button
              type="button"
              onClick={() => setShowPasswordReset(true)}
              className="text-sm text-blue-600 hover:text-blue-500 transition-colors"
            >
              Forgot your password?
            </button>
            <p className="text-sm text-gray-600">
              Don't have an account?{' '}
              <Link to="/setup" className="font-medium text-blue-600 hover:text-blue-500 transition-colors">
                Create one here
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}