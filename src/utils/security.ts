/**
 * Security utilities and configurations for the Personal Journal application
 * Implements security best practices including CSRF protection, XSS prevention, and secure headers
 */

// Security headers configuration
export const securityHeaders = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https: blob:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "media-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests"
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()'
}

// Input validation patterns
export const validationPatterns = {
  email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
  password: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/,
  name: /^[a-zA-Z\s'-]{1,50}$/,
  alphanumeric: /^[a-zA-Z0-9\s]{1,100}$/,
  safeText: /^[a-zA-Z0-9\s.,!?'-]{1,1000}$/
}

// XSS Prevention utilities
export class SecurityUtils {
  /**
   * Sanitize HTML content to prevent XSS attacks
   */
  static sanitizeHtml(input: string): string {
    if (!input) return ''
    
    return input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;')
      .replace(/\//g, '&#x2F;')
  }

  /**
   * Validate input against common injection patterns
   */
  static validateInput(input: string, type: keyof typeof validationPatterns = 'safeText'): boolean {
    if (!input) return false
    
    const pattern = validationPatterns[type]
    return pattern.test(input)
  }

  /**
   * Generate a secure random token for CSRF protection
   */
  static generateCSRFToken(): string {
    const array = new Uint8Array(32)
    crypto.getRandomValues(array)
    return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('')
  }

  /**
   * Validate CSRF token
   */
  static validateCSRFToken(token: string, expectedToken: string): boolean {
    if (!token || !expectedToken) return false
    return token === expectedToken
  }

  /**
   * Rate limiting check (simple implementation)
   */
  static checkRateLimit(key: string, maxAttempts: number = 5, windowMs: number = 15 * 60 * 1000): boolean {
    const now = Date.now()
    const attempts = JSON.parse(localStorage.getItem(`rate_limit_${key}`) || '[]')
    
    // Filter out old attempts
    const recentAttempts = attempts.filter((timestamp: number) => now - timestamp < windowMs)
    
    if (recentAttempts.length >= maxAttempts) {
      return false
    }
    
    // Add current attempt
    recentAttempts.push(now)
    localStorage.setItem(`rate_limit_${key}`, JSON.stringify(recentAttempts))
    
    return true
  }

  /**
   * Secure password validation
   */
  static validatePassword(password: string): { isValid: boolean; errors: string[] } {
    const errors: string[] = []
    
    if (password.length < 8) {
      errors.push('Password must be at least 8 characters long')
    }
    
    if (!/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter')
    }
    
    if (!/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter')
    }
    
    if (!/\d/.test(password)) {
      errors.push('Password must contain at least one number')
    }
    
    if (!/[@$!%*?&]/.test(password)) {
      errors.push('Password must contain at least one special character (@$!%*?&)')
    }
    
    return {
      isValid: errors.length === 0,
      errors
    }
  }

  /**
   * Secure email validation
   */
  static validateEmail(email: string): boolean {
    return validationPatterns.email.test(email)
  }

  /**
   * Check for common SQL injection patterns
   */
  static detectSQLInjection(input: string): boolean {
    const sqlPatterns = [
      /('|(\-\-)|(;)|(\||\|)|(\*|\*))/i,
      /(union|select|insert|delete|update|drop|create|alter|exec|execute)/i,
      /(script|javascript|vbscript|onload|onerror|onclick)/i
    ]
    
    return sqlPatterns.some(pattern => pattern.test(input))
  }

  /**
   * Log security events
   */
  static logSecurityEvent(event: string, details: any = {}) {
    const logEntry = {
      timestamp: new Date().toISOString(),
      event,
      details,
      userAgent: navigator.userAgent,
      url: window.location.href
    }
    
    console.warn('[SECURITY EVENT]', logEntry)
    
    // In production, this should be sent to a security monitoring service
    // For now, we'll store it locally for debugging
    const securityLogs = JSON.parse(localStorage.getItem('security_logs') || '[]')
    securityLogs.push(logEntry)
    
    // Keep only the last 100 logs
    if (securityLogs.length > 100) {
      securityLogs.splice(0, securityLogs.length - 100)
    }
    
    localStorage.setItem('security_logs', JSON.stringify(securityLogs))
  }
}

// CSRF Protection Hook
import { useState, useEffect } from 'react'

export const useCSRFProtection = () => {
  const [csrfToken, setCSRFToken] = useState<string>('')
  
  useEffect(() => {
    const token = SecurityUtils.generateCSRFToken()
    setCSRFToken(token)
    sessionStorage.setItem('csrf_token', token)
  }, [])
  
  const validateRequest = (providedToken: string): boolean => {
    const storedToken = sessionStorage.getItem('csrf_token')
    return SecurityUtils.validateCSRFToken(providedToken, storedToken || '')
  }
  
  return { csrfToken, validateRequest }
}

// Security middleware for API calls
export const secureApiCall = async (url: string, options: RequestInit = {}) => {
  const csrfToken = sessionStorage.getItem('csrf_token')
  
  const secureOptions: RequestInit = {
    ...options,
    headers: {
      ...options.headers,
      'X-CSRF-Token': csrfToken || '',
      'Content-Type': 'application/json'
    }
  }
  
  // Log the API call for security monitoring
  SecurityUtils.logSecurityEvent('API_CALL', {
    url,
    method: options.method || 'GET',
    hasCSRF: !!csrfToken
  })
  
  return fetch(url, secureOptions)
}

export default SecurityUtils