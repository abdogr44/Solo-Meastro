import { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { TOTP } from 'otpauth'
import QRCode from 'qrcode'
import { Shield, Copy, Check, Eye, EyeOff, RefreshCw } from 'lucide-react'

interface TwoFactorSetupProps {
  onComplete?: () => void
  onCancel?: () => void
}

export default function TwoFactorSetup({ onComplete, onCancel }: TwoFactorSetupProps) {
  const { user } = useAuth()
  const [step, setStep] = useState<'setup' | 'verify' | 'complete'>('setup')
  const [secret, setSecret] = useState('')
  const [qrCodeUrl, setQrCodeUrl] = useState('')
  const [verificationCode, setVerificationCode] = useState('')
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [showBackupCodes, setShowBackupCodes] = useState(false)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    if (user) {
      generateTOTPSecret()
    }
  }, [user])

  const generateTOTPSecret = async () => {
    try {
      // Generate a random secret (32 characters base32)
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
      let newSecret = ''
      for (let i = 0; i < 32; i++) {
        newSecret += chars.charAt(Math.floor(Math.random() * chars.length))
      }

      setSecret(newSecret)

      // Create TOTP URI for QR code
      const totp = new TOTP({
        issuer: 'Personal Journal',
        label: user?.email || 'User',
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: newSecret
      })

      const uri = totp.toString()
      
      // Generate QR code
      const qrUrl = await QRCode.toDataURL(uri)
      setQrCodeUrl(qrUrl)

      // Generate backup codes
      const codes = generateBackupCodes()
      setBackupCodes(codes)
    } catch (err) {
      console.error('Error generating TOTP secret:', err)
      setError('Failed to generate 2FA setup. Please try again.')
    }
  }

  const generateBackupCodes = (): string[] => {
    const codes: string[] = []
    for (let i = 0; i < 10; i++) {
      const code = Math.random().toString(36).substring(2, 10).toUpperCase()
      codes.push(code)
    }
    return codes
  }

  const verifyTOTP = async () => {
    if (!verificationCode || verificationCode.length !== 6) {
      setError('Please enter a valid 6-digit code')
      return
    }

    setIsLoading(true)
    setError('')

    try {
      // Verify the TOTP code
      const totp = new TOTP({
        issuer: 'Personal Journal',
        label: user?.email || 'User',
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: secret
      })

      const isValid = totp.validate({ token: verificationCode, window: 1 })

      if (isValid !== null) {
        // Save 2FA settings to user profile
        const { error: updateError } = await supabase
          .from('users')
          .update({
            two_factor_enabled: true,
            two_factor_secret: secret,
            backup_codes: backupCodes
          })
          .eq('id', user?.id)

        if (updateError) {
          throw updateError
        }

        setStep('complete')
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

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedCode(text)
      setTimeout(() => setCopiedCode(null), 2000)
    } catch (err) {
      console.error('Failed to copy to clipboard:', err)
    }
  }

  const downloadBackupCodes = () => {
    const content = `Personal Journal - Backup Codes\n\nGenerated: ${new Date().toLocaleDateString()}\nAccount: ${user?.email}\n\nBackup Codes (use each code only once):\n${backupCodes.map((code, index) => `${index + 1}. ${code}`).join('\n')}\n\nKeep these codes in a safe place. You can use them to access your account if you lose your authenticator device.`
    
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

  if (step === 'setup') {
    return (
      <div className="max-w-md mx-auto bg-white rounded-lg shadow-lg p-6">
        <div className="text-center mb-6">
          <Shield className="w-12 h-12 text-blue-600 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900">Enable Two-Factor Authentication</h2>
          <p className="text-gray-600 mt-2">
            Add an extra layer of security to your account
          </p>
        </div>

        <div className="space-y-6">
          <div className="text-center">
            <h3 className="text-lg font-semibold mb-4">Step 1: Scan QR Code</h3>
            <p className="text-sm text-gray-600 mb-4">
              Scan this QR code with your authenticator app (Google Authenticator, Authy, etc.)
            </p>
            {qrCodeUrl && (
              <div className="bg-white p-4 rounded-lg border inline-block">
                <img src={qrCodeUrl} alt="2FA QR Code" className="w-48 h-48" />
              </div>
            )}
          </div>

          <div>
            <h3 className="text-lg font-semibold mb-2">Manual Entry</h3>
            <p className="text-sm text-gray-600 mb-2">
              If you can't scan the QR code, enter this secret manually:
            </p>
            <div className="flex items-center space-x-2">
              <code className="bg-gray-100 px-3 py-2 rounded text-sm font-mono flex-1">
                {secret}
              </code>
              <button
                onClick={() => copyToClipboard(secret)}
                className="p-2 text-gray-500 hover:text-gray-700 transition-colors"
                title="Copy secret"
              >
                {copiedCode === secret ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="flex space-x-3">
            <button
              onClick={() => setStep('verify')}
              className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors"
            >
              Continue
            </button>
            {onCancel && (
              <button
                onClick={onCancel}
                className="px-4 py-2 text-gray-600 hover:text-gray-800 transition-colors"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (step === 'verify') {
    return (
      <div className="max-w-md mx-auto bg-white rounded-lg shadow-lg p-6">
        <div className="text-center mb-6">
          <Shield className="w-12 h-12 text-blue-600 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900">Verify Setup</h2>
          <p className="text-gray-600 mt-2">
            Enter the 6-digit code from your authenticator app
          </p>
        </div>

        <div className="space-y-4">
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
            />
          </div>

          {error && (
            <div className="text-red-600 text-sm text-center">
              {error}
            </div>
          )}

          <div className="flex space-x-3">
            <button
              onClick={() => setStep('setup')}
              className="px-4 py-2 text-gray-600 hover:text-gray-800 transition-colors"
            >
              Back
            </button>
            <button
              onClick={verifyTOTP}
              disabled={isLoading || verificationCode.length !== 6}
              className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center"
            >
              {isLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                'Verify & Enable'
              )}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (step === 'complete') {
    return (
      <div className="max-w-md mx-auto bg-white rounded-lg shadow-lg p-6">
        <div className="text-center mb-6">
          <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <Check className="w-6 h-6 text-green-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900">2FA Enabled Successfully!</h2>
          <p className="text-gray-600 mt-2">
            Your account is now protected with two-factor authentication
          </p>
        </div>

        <div className="space-y-6">
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-yellow-800 mb-2">Important: Save Your Backup Codes</h3>
            <p className="text-sm text-yellow-700 mb-4">
              These backup codes can be used to access your account if you lose your authenticator device. Each code can only be used once.
            </p>
            
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-medium text-yellow-800">Backup Codes</span>
              <button
                onClick={() => setShowBackupCodes(!showBackupCodes)}
                className="text-yellow-600 hover:text-yellow-800 transition-colors flex items-center space-x-1"
              >
                {showBackupCodes ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span className="text-sm">{showBackupCodes ? 'Hide' : 'Show'}</span>
              </button>
            </div>

            {showBackupCodes && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  {backupCodes.map((code, index) => (
                    <div key={index} className="flex items-center space-x-2">
                      <code className="bg-white px-2 py-1 rounded text-xs font-mono flex-1">
                        {code}
                      </code>
                      <button
                        onClick={() => copyToClipboard(code)}
                        className="p-1 text-yellow-600 hover:text-yellow-800 transition-colors"
                        title="Copy code"
                      >
                        {copiedCode === code ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  onClick={downloadBackupCodes}
                  className="w-full mt-3 bg-yellow-600 text-white py-2 px-4 rounded text-sm hover:bg-yellow-700 transition-colors"
                >
                  Download Backup Codes
                </button>
              </div>
            )}
          </div>

          <button
            onClick={onComplete}
            className="w-full bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors"
          >
            Continue
          </button>
        </div>
      </div>
    )
  }

  return null
}