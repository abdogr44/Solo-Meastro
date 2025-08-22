import React, { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { TOTP } from 'otpauth'
import { Shield, RefreshCw, ArrowLeft, Key } from 'lucide-react'

interface TwoFactorVerificationProps {
  email: string
  password: string
  onSuccess: () => void
  onBack: () => void
}

export default function TwoFactorVerification({ email, password, onSuccess, onBack }: TwoFactorVerificationProps) {
  const { signIn, signInWithoutAuth } = useAuth()
  const [verificationCode, setVerificationCode] = useState('')
  const [backupCode, setBackupCode] = useState('')
  const [useBackupCode, setUseBackupCode] = useState(false)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const verifyTOTP = async () => {
    if (!verificationCode || verificationCode.length !== 6) {
      setError('Please enter a valid 6-digit code')
      return
    }

    setIsLoading(true)
    setError('')

    try {
      // First, get user's 2FA secret
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('two_factor_secret, backup_codes')
        .eq('email', email)
        .single()

      if (userError || !userData?.two_factor_secret) {
        throw new Error('2FA configuration not found')
      }

      // Verify the TOTP code
      const totp = new TOTP({
        issuer: 'Personal Journal',
        label: email,
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: userData.two_factor_secret
      })

      const isValid = totp.validate({ token: verificationCode, window: 1 })

      if (isValid !== null) {
        // TOTP is valid, proceed with sign in
        const { error: signInError } = await signInWithoutAuth(email, password)
        
        if (signInError) {
          setError('Failed to sign in after verification')
          return
        }
        
        onSuccess()
      } else {
        setError('Invalid verification code. Please try again.')
      }
    } catch (err) {
      console.error('Error verifying TOTP:', err)
      setError('Failed to verify code. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const verifyBackupCode = async () => {
    if (!backupCode || backupCode.length < 6) {
      setError('Please enter a valid backup code')
      return
    }

    setIsLoading(true)
    setError('')

    try {
      // Get user's backup codes
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('backup_codes')
        .eq('email', email)
        .single()

      if (userError || !userData?.backup_codes) {
        throw new Error('Backup codes not found')
      }

      const backupCodes = userData.backup_codes as string[]
      const normalizedCode = backupCode.toUpperCase().trim()

      if (backupCodes.includes(normalizedCode)) {
        // Remove used backup code
        const updatedCodes = backupCodes.filter(code => code !== normalizedCode)
        
        await supabase
          .from('users')
          .update({ backup_codes: updatedCodes })
          .eq('email', email)

        // Backup code is valid, proceed with sign in
        const { error: signInError } = await signInWithoutAuth(email, password)
        
        if (signInError) {
          setError('Failed to sign in after verification')
          return
        }
        
        onSuccess()
      } else {
        setError('Invalid backup code or code already used.')
      }
    } catch (err) {
      console.error('Error verifying backup code:', err)
      setError('Failed to verify backup code. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (useBackupCode) {
      await verifyBackupCode()
    } else {
      await verifyTOTP()
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-6">
        <div className="text-center mb-6">
          <Shield className="w-12 h-12 text-blue-600 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900">Two-Factor Authentication</h2>
          <p className="text-gray-600 mt-2">
            {useBackupCode 
              ? 'Enter one of your backup codes'
              : 'Enter the 6-digit code from your authenticator app'
            }
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!useBackupCode ? (
            <div>
              <label htmlFor="verification-code" className="block text-sm font-medium text-gray-700 mb-2">
                Verification Code
              </label>
              <input
                id="verification-code"
                type="text"
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center text-2xl font-mono tracking-widest"
                placeholder="000000"
                maxLength={6}
                autoComplete="one-time-code"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="backup-code" className="block text-sm font-medium text-gray-700 mb-2">
                Backup Code
              </label>
              <input
                id="backup-code"
                type="text"
                value={backupCode}
                onChange={(e) => setBackupCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center text-lg font-mono tracking-wider"
                placeholder="XXXXXXXX"
                maxLength={8}
              />
            </div>
          )}

          {error && (
            <div className="text-red-600 text-sm text-center bg-red-50 p-3 rounded-lg">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading || (!useBackupCode && verificationCode.length !== 6) || (useBackupCode && backupCode.length < 6)}
            className="w-full bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center"
          >
            {isLoading ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              'Verify & Sign In'
            )}
          </button>

          <div className="text-center">
            <button
              type="button"
              onClick={() => {
                setUseBackupCode(!useBackupCode)
                setVerificationCode('')
                setBackupCode('')
                setError('')
              }}
              className="text-sm text-blue-600 hover:text-blue-500 transition-colors"
            >
              {useBackupCode ? 'Use authenticator app instead' : 'Use backup code instead'}
            </button>
          </div>

          <div className="text-center">
            <button
              type="button"
              onClick={onBack}
              className="text-sm text-gray-600 hover:text-gray-800 transition-colors flex items-center justify-center space-x-1 mx-auto"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to login</span>
            </button>
          </div>
        </form>

        <div className="mt-6 p-4 bg-gray-50 rounded-lg">
          <h3 className="text-sm font-medium text-gray-900 mb-2">Having trouble?</h3>
          <ul className="text-xs text-gray-600 space-y-1">
            <li>• Make sure your device's time is synchronized</li>
            <li>• Try refreshing your authenticator app</li>
            <li>• Use a backup code if your device is unavailable</li>
          </ul>
        </div>
      </div>
    </div>
  )
}