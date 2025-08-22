import React, { useState, useEffect } from 'react'
import { useSecurityContext } from './SecurityProvider'
import { AlertTriangle, Shield, Eye, EyeOff } from 'lucide-react'

interface SecureInputProps {
  type?: 'text' | 'email' | 'password' | 'textarea'
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  validationType?: 'email' | 'password' | 'name' | 'alphanumeric' | 'safeText'
  required?: boolean
  disabled?: boolean
  maxLength?: number
  minLength?: number
  showValidation?: boolean
  label?: string
  id?: string
  autoComplete?: string
  rows?: number
}

export const SecureInput: React.FC<SecureInputProps> = ({
  type = 'text',
  value,
  onChange,
  placeholder,
  className = '',
  validationType = 'safeText',
  required = false,
  disabled = false,
  maxLength,
  minLength,
  showValidation = true,
  label,
  id,
  autoComplete,
  rows = 3
}) => {
  const { validateInput, sanitizeInput, logSecurityEvent } = useSecurityContext()
  const [isValid, setIsValid] = useState(true)
  const [validationErrors, setValidationErrors] = useState<string[]>([])
  const [showPassword, setShowPassword] = useState(false)
  const [isFocused, setIsFocused] = useState(false)

  useEffect(() => {
    if (value && showValidation) {
      validateCurrentInput()
    }
  }, [value, validationType])

  const validateCurrentInput = () => {
    const errors: string[] = []
    let valid = true

    // Length validation
    if (required && !value.trim()) {
      errors.push('This field is required')
      valid = false
    }

    if (minLength && value.length < minLength) {
      errors.push(`Minimum length is ${minLength} characters`)
      valid = false
    }

    if (maxLength && value.length > maxLength) {
      errors.push(`Maximum length is ${maxLength} characters`)
      valid = false
    }

    // Type-specific validation
    if (value && !validateInput(value, validationType)) {
      switch (validationType) {
        case 'email':
          errors.push('Please enter a valid email address')
          break
        case 'password':
          errors.push('Password must contain at least 8 characters, including uppercase, lowercase, number, and special character')
          break
        case 'name':
          errors.push('Name can only contain letters, spaces, hyphens, and apostrophes')
          break
        case 'alphanumeric':
          errors.push('Only letters, numbers, and spaces are allowed')
          break
        default:
          errors.push('Invalid input detected')
      }
      valid = false
    }

    setIsValid(valid)
    setValidationErrors(errors)
    return valid
  }

  const handleInputChange = (newValue: string) => {
    // Sanitize input to prevent XSS
    const sanitizedValue = sanitizeInput(newValue)
    
    // Check for suspicious patterns
    if (newValue !== sanitizedValue) {
      logSecurityEvent('XSS_ATTEMPT_BLOCKED', {
        original: newValue.substring(0, 100),
        sanitized: sanitizedValue.substring(0, 100),
        field: id || 'unknown'
      })
    }

    // Apply length limits
    let finalValue = sanitizedValue
    if (maxLength && finalValue.length > maxLength) {
      finalValue = finalValue.substring(0, maxLength)
    }

    onChange(finalValue)
  }

  const handleFocus = () => {
    setIsFocused(true)
  }

  const handleBlur = () => {
    setIsFocused(false)
    if (showValidation) {
      validateCurrentInput()
    }
  }

  const getInputClassName = () => {
    const baseClasses = 'w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 transition-colors'
    const validationClasses = showValidation && value ? 
      (isValid ? 'border-green-300 focus:ring-green-500' : 'border-red-300 focus:ring-red-500') :
      'border-gray-300 focus:ring-blue-500'
    
    return `${baseClasses} ${validationClasses} ${className}`
  }

  const renderInput = () => {
    const commonProps = {
      id,
      value,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => handleInputChange(e.target.value),
      onFocus: handleFocus,
      onBlur: handleBlur,
      placeholder,
      disabled,
      className: getInputClassName(),
      autoComplete,
      maxLength
    }

    if (type === 'textarea') {
      return (
        <textarea
          {...commonProps}
          rows={rows}
        />
      )
    }

    if (type === 'password') {
      return (
        <div className="relative">
          <input
            {...commonProps}
            type={showPassword ? 'text' : 'password'}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-gray-700"
            tabIndex={-1}
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>
      )
    }

    return (
      <input
        {...commonProps}
        type={type}
      />
    )
  }

  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-gray-700">
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
          {showValidation && isValid && value && (
            <Shield className="inline-block w-4 h-4 text-green-500 ml-2" />
          )}
        </label>
      )}
      
      {renderInput()}
      
      {showValidation && validationErrors.length > 0 && (
        <div className="space-y-1">
          {validationErrors.map((error, index) => (
            <div key={index} className="flex items-center text-sm text-red-600">
              <AlertTriangle className="w-4 h-4 mr-1" />
              {error}
            </div>
          ))}
        </div>
      )}
      
      {showValidation && isFocused && type === 'password' && (
        <div className="text-xs text-gray-600 space-y-1">
          <div>Password requirements:</div>
          <ul className="list-disc list-inside space-y-1 ml-2">
            <li className={value.length >= 8 ? 'text-green-600' : 'text-gray-500'}>
              At least 8 characters
            </li>
            <li className={/[A-Z]/.test(value) ? 'text-green-600' : 'text-gray-500'}>
              One uppercase letter
            </li>
            <li className={/[a-z]/.test(value) ? 'text-green-600' : 'text-gray-500'}>
              One lowercase letter
            </li>
            <li className={/\d/.test(value) ? 'text-green-600' : 'text-gray-500'}>
              One number
            </li>
            <li className={/[@$!%*?&]/.test(value) ? 'text-green-600' : 'text-gray-500'}>
              One special character (@$!%*?&)
            </li>
          </ul>
        </div>
      )}
      
      {maxLength && (
        <div className="text-xs text-gray-500 text-right">
          {value.length}/{maxLength}
        </div>
      )}
    </div>
  )
}

export default SecureInput