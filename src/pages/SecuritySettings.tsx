import { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import TwoFactorSetup from '../components/TwoFactorSetup'
import { Shield, Check, X, AlertTriangle, Key, Smartphone, Download, RefreshCw } from 'lucide-react'

interface SecurityStatus {
  twoFactorEnabled: boolean
  backupCodesCount: number
  lastPasswordChange: string | null
  accountCreated: string
}

export default function SecuritySettings() {
  const { user, signOut } = useAuth()
  const [securityStatus, setSecurityStatus] = useState<SecurityStatus | null>(null)
  const [showTwoFactorSetup, setShowTwoFactorSetup] = useState(false)
  const [showDisable2FA, setShowDisable2FA] = useState(false)
  const [disableCode, setDisableCode] = useState('')
  const [newBackupCodes, setNewBackupCodes] = useState<string[]>([])
  const [showNewBackupCodes, setShowNewBackupCodes] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    if (user) {
      loadSecurityStatus()
    }
  }, [user])

  const loadSecurityStatus = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('two_factor_enabled, backup_codes, created_at, updated_at')
        .eq('id', user?.id)
        .single()

      if (error) throw error

      setSecurityStatus({
        twoFactorEnabled: data.two_factor_enabled || false,
        backupCodesCount: data.backup_codes ? data.backup_codes.length : 0,
        lastPasswordChange: data.updated_at,
        accountCreated: data.created_at
      })
    } catch (err) {
      console.error('Error loading security status:', err)
      setError('Failed to load security settings')
    }
  }

  const disable2FA = async () => {
    if (!disableCode || disableCode.length !== 6) {
      setError('Please enter a valid 6-digit code')
      return
    }

    setIsLoading(true)
    setError('')

    try {
      // Verify the code before disabling
      const { data: userData, error: userError } = await supabase
        .from('users')
        .select('two_factor_secret')
        .eq('id', user?.id)
        .single()

      if (userError || !userData?.two_factor_secret) {
        throw new Error('2FA configuration not found')
      }

      // Import TOTP here to avoid issues
      const { TOTP } = await import('otpauth')
      
      const totp = new TOTP({
        issuer: 'Personal Journal',
        label: user?.email || 'User',
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: userData.two_factor_secret
      })

      const isValid = totp.validate({ token: disableCode, window: 1 })

      if (isValid !== null) {
        // Disable 2FA
        const { error: updateError } = await supabase
          .from('users')
          .update({
            two_factor_enabled: false,
            two_factor_secret: null,
            backup_codes: null
          })
          .eq('id', user?.id)

        if (updateError) throw updateError

        setSuccess('Two-factor authentication has been disabled')
        setShowDisable2FA(false)
        setDisableCode('')
        await loadSecurityStatus()
      } else {
        setError('Invalid verification code')
      }
    } catch (err) {
      console.error('Error disabling 2FA:', err)
      setError('Failed to disable 2FA. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const generateNewBackupCodes = async () => {
    setIsLoading(true)
    setError('')

    try {
      // Generate new backup codes
      const codes: string[] = []
      for (let i = 0; i < 10; i++) {
        const code = Math.random().toString(36).substring(2, 10).toUpperCase()
        codes.push(code)
      }

      // Update user's backup codes
      const { error: updateError } = await supabase
        .from('users')
        .update({ backup_codes: codes })
        .eq('id', user?.id)

      if (updateError) throw updateError

      setNewBackupCodes(codes)
      setShowNewBackupCodes(true)
      setSuccess('New backup codes generated successfully')
      await loadSecurityStatus()
    } catch (err) {
      console.error('Error generating backup codes:', err)
      setError('Failed to generate new backup codes')
    } finally {
      setIsLoading(false)
    }
  }

  const downloadBackupCodes = () => {
    const content = `Personal Journal - Backup Codes\n\nGenerated: ${new Date().toLocaleDateString()}\nAccount: ${user?.email}\n\nBackup Codes (use each code only once):\n${newBackupCodes.map((code, index) => `${index + 1}. ${code}`).join('\n')}\n\nKeep these codes in a safe place. You can use them to access your account if you lose your authenticator device.`
    
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'personal-journal-backup-codes.txt'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  if (showTwoFactorSetup) {
    return (
      <div className="min-h-screen bg-gray-50 py-8">
        <div className="max-w-4xl mx-auto px-4">
          <TwoFactorSetup
            onComplete={() => {
              setShowTwoFactorSetup(false)
              loadSecurityStatus()
              setSuccess('Two-factor authentication enabled successfully!')
            }}
            onCancel={() => setShowTwoFactorSetup(false)}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 flex items-center">
            <Shield className="w-8 h-8 mr-3 text-blue-600" />
            Security Settings
          </h1>
          <p className="text-gray-600 mt-2">
            Manage your account security and privacy settings
          </p>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-center">
            <AlertTriangle className="w-5 h-5 text-red-600 mr-3" />
            <span className="text-red-700">{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-6 bg-green-50 border border-green-200 rounded-lg p-4 flex items-center">
            <Check className="w-5 h-5 text-green-600 mr-3" />
            <span className="text-green-700">{success}</span>
          </div>
        )}

        <div className="space-y-6">
          {/* Two-Factor Authentication */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <Smartphone className="w-6 h-6 text-blue-600 mr-3" />
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">Two-Factor Authentication</h2>
                  <p className="text-gray-600">Add an extra layer of security to your account</p>
                </div>
              </div>
              <div className="flex items-center">
                {securityStatus?.twoFactorEnabled ? (
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-green-100 text-green-800">
                    <Check className="w-4 h-4 mr-1" />
                    Enabled
                  </span>
                ) : (
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-red-100 text-red-800">
                    <X className="w-4 h-4 mr-1" />
                    Disabled
                  </span>
                )}
              </div>
            </div>

            {securityStatus?.twoFactorEnabled ? (
              <div className="space-y-4">
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <p className="text-green-800 text-sm">
                    Your account is protected with two-factor authentication. You have {securityStatus.backupCodesCount} backup codes remaining.
                  </p>
                </div>

                <div className="flex space-x-3">
                  <button
                    onClick={generateNewBackupCodes}
                    disabled={isLoading}
                    className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center"
                  >
                    {isLoading ? (
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4 mr-2" />
                    )}
                    Generate New Backup Codes
                  </button>
                  <button
                    onClick={() => setShowDisable2FA(true)}
                    className="border border-red-300 text-red-700 px-4 py-2 rounded-lg hover:bg-red-50 transition-colors"
                  >
                    Disable 2FA
                  </button>
                </div>

                {showDisable2FA && (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                    <h3 className="font-semibold text-red-800 mb-2">Disable Two-Factor Authentication</h3>
                    <p className="text-red-700 text-sm mb-4">
                      Enter your current 2FA code to disable two-factor authentication:
                    </p>
                    <div className="flex space-x-3">
                      <input
                        type="text"
                        value={disableCode}
                        onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center font-mono"
                        placeholder="000000"
                        maxLength={6}
                      />
                      <button
                        onClick={disable2FA}
                        disabled={isLoading || disableCode.length !== 6}
                        className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 disabled:opacity-50 transition-colors"
                      >
                        {isLoading ? 'Disabling...' : 'Disable'}
                      </button>
                      <button
                        onClick={() => {
                          setShowDisable2FA(false)
                          setDisableCode('')
                          setError('')
                        }}
                        className="border border-gray-300 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-50 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <p className="text-yellow-800 text-sm">
                    Two-factor authentication is not enabled. Enable it now to add an extra layer of security to your account.
                  </p>
                </div>
                <button
                  onClick={() => setShowTwoFactorSetup(true)}
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Enable Two-Factor Authentication
                </button>
              </div>
            )}
          </div>

          {/* New Backup Codes Modal */}
          {showNewBackupCodes && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
              <div className="bg-white rounded-lg p-6 max-w-md w-full">
                <h3 className="text-lg font-semibold mb-4">New Backup Codes Generated</h3>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
                  <p className="text-yellow-800 text-sm mb-3">
                    Save these backup codes in a safe place. Each code can only be used once.
                  </p>
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    {newBackupCodes.map((code, index) => (
                      <code key={index} className="bg-white px-2 py-1 rounded text-xs font-mono">
                        {code}
                      </code>
                    ))}
                  </div>
                  <button
                    onClick={downloadBackupCodes}
                    className="w-full bg-yellow-600 text-white py-2 px-4 rounded text-sm hover:bg-yellow-700 transition-colors flex items-center justify-center"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Download Backup Codes
                  </button>
                </div>
                <button
                  onClick={() => {
                    setShowNewBackupCodes(false)
                    setNewBackupCodes([])
                  }}
                  className="w-full bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  I've Saved My Backup Codes
                </button>
              </div>
            </div>
          )}

          {/* Account Information */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center mb-4">
              <Key className="w-6 h-6 text-blue-600 mr-3" />
              <div>
                <h2 className="text-xl font-semibold text-gray-900">Account Information</h2>
                <p className="text-gray-600">View your account security details</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">Email Address</span>
                <span className="font-medium">{user?.email}</span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-gray-100">
                <span className="text-gray-600">Account Created</span>
                <span className="font-medium">
                  {securityStatus?.accountCreated 
                    ? new Date(securityStatus.accountCreated).toLocaleDateString()
                    : 'Unknown'
                  }
                </span>
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="text-gray-600">Two-Factor Authentication</span>
                <span className={`font-medium ${
                  securityStatus?.twoFactorEnabled ? 'text-green-600' : 'text-red-600'
                }`}>
                  {securityStatus?.twoFactorEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </div>
            </div>
          </div>

          {/* Security Recommendations */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Security Recommendations</h2>
            <div className="space-y-3">
              <div className="flex items-start">
                <div className={`w-5 h-5 rounded-full flex items-center justify-center mr-3 mt-0.5 ${
                  securityStatus?.twoFactorEnabled ? 'bg-green-100' : 'bg-red-100'
                }`}>
                  {securityStatus?.twoFactorEnabled ? (
                    <Check className="w-3 h-3 text-green-600" />
                  ) : (
                    <X className="w-3 h-3 text-red-600" />
                  )}
                </div>
                <div>
                  <p className="font-medium text-gray-900">Enable Two-Factor Authentication</p>
                  <p className="text-gray-600 text-sm">Protect your account with an additional security layer</p>
                </div>
              </div>
              <div className="flex items-start">
                <div className="w-5 h-5 rounded-full flex items-center justify-center mr-3 mt-0.5 bg-green-100">
                  <Check className="w-3 h-3 text-green-600" />
                </div>
                <div>
                  <p className="font-medium text-gray-900">Use a Strong Password</p>
                  <p className="text-gray-600 text-sm">Your password should be unique and complex</p>
                </div>
              </div>
              <div className="flex items-start">
                <div className="w-5 h-5 rounded-full flex items-center justify-center mr-3 mt-0.5 bg-green-100">
                  <Check className="w-3 h-3 text-green-600" />
                </div>
                <div>
                  <p className="font-medium text-gray-900">Keep Backup Codes Safe</p>
                  <p className="text-gray-600 text-sm">Store your backup codes in a secure location</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}