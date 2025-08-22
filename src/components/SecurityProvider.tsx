import React, { createContext, useContext, useEffect, useState } from 'react'
import { SecurityUtils, securityHeaders } from '../utils/security'

interface SecurityContextType {
  csrfToken: string
  validateInput: (input: string, type?: string) => boolean
  sanitizeInput: (input: string) => string
  checkRateLimit: (key: string, maxAttempts?: number) => boolean
  logSecurityEvent: (event: string, details?: any) => void
}

const SecurityContext = createContext<SecurityContextType | undefined>(undefined)

export const useSecurityContext = () => {
  const context = useContext(SecurityContext)
  if (!context) {
    throw new Error('useSecurityContext must be used within a SecurityProvider')
  }
  return context
}

interface SecurityProviderProps {
  children: React.ReactNode
}

export const SecurityProvider: React.FC<SecurityProviderProps> = ({ children }) => {
  const [csrfToken, setCSRFToken] = useState<string>('')

  useEffect(() => {
    // Apply security headers (in a real app, these would be set by the server)
    const applySecurityHeaders = () => {
      // Create meta tags for security policies
      const existingCSP = document.querySelector('meta[http-equiv="Content-Security-Policy"]')
      if (!existingCSP) {
        const cspMeta = document.createElement('meta')
        cspMeta.setAttribute('http-equiv', 'Content-Security-Policy')
        cspMeta.setAttribute('content', securityHeaders['Content-Security-Policy'])
        document.head.appendChild(cspMeta)
      }

      // Set X-Frame-Options equivalent
      const existingFrameOptions = document.querySelector('meta[name="frame-options"]')
      if (!existingFrameOptions) {
        const frameOptionsMeta = document.createElement('meta')
        frameOptionsMeta.setAttribute('name', 'frame-options')
        frameOptionsMeta.setAttribute('content', 'DENY')
        document.head.appendChild(frameOptionsMeta)
      }

      // Set referrer policy
      const existingReferrer = document.querySelector('meta[name="referrer"]')
      if (!existingReferrer) {
        const referrerMeta = document.createElement('meta')
        referrerMeta.setAttribute('name', 'referrer')
        referrerMeta.setAttribute('content', 'strict-origin-when-cross-origin')
        document.head.appendChild(referrerMeta)
      }
    }

    // Generate CSRF token
    const token = SecurityUtils.generateCSRFToken()
    setCSRFToken(token)
    sessionStorage.setItem('csrf_token', token)

    // Apply security headers
    applySecurityHeaders()

    // Set up security event listeners
    const handleSecurityViolation = (event: SecurityPolicyViolationEvent) => {
      SecurityUtils.logSecurityEvent('CSP_VIOLATION', {
        violatedDirective: event.violatedDirective,
        blockedURI: event.blockedURI,
        documentURI: event.documentURI,
        originalPolicy: event.originalPolicy
      })
    }

    // Listen for CSP violations
    document.addEventListener('securitypolicyviolation', handleSecurityViolation)

    // Monitor for suspicious activity
    const monitorSuspiciousActivity = () => {
      // Monitor for rapid form submissions
      let formSubmissionCount = 0
      const resetCount = () => { formSubmissionCount = 0 }
      
      document.addEventListener('submit', () => {
        formSubmissionCount++
        if (formSubmissionCount > 5) {
          SecurityUtils.logSecurityEvent('SUSPICIOUS_FORM_ACTIVITY', {
            submissionCount: formSubmissionCount,
            timeframe: '1 minute'
          })
        }
        setTimeout(resetCount, 60000) // Reset after 1 minute
      })

      // Monitor for console access (potential developer tools usage)
      let devToolsOpen = false
      const threshold = 160
      
      const detectDevTools = () => {
        if (window.outerHeight - window.innerHeight > threshold || 
            window.outerWidth - window.innerWidth > threshold) {
          if (!devToolsOpen) {
            devToolsOpen = true
            SecurityUtils.logSecurityEvent('DEV_TOOLS_DETECTED', {
              timestamp: new Date().toISOString()
            })
          }
        } else {
          devToolsOpen = false
        }
      }
      
      setInterval(detectDevTools, 1000)
    }

    monitorSuspiciousActivity()

    return () => {
      document.removeEventListener('securitypolicyviolation', handleSecurityViolation)
    }
  }, [])

  const validateInput = (input: string, type: string = 'safeText'): boolean => {
    // Check for SQL injection patterns
    if (SecurityUtils.detectSQLInjection(input)) {
      SecurityUtils.logSecurityEvent('SQL_INJECTION_ATTEMPT', {
        input: input.substring(0, 100), // Log only first 100 chars for privacy
        type
      })
      return false
    }

    // Validate against pattern
    return SecurityUtils.validateInput(input, type as any)
  }

  const sanitizeInput = (input: string): string => {
    return SecurityUtils.sanitizeHtml(input)
  }

  const checkRateLimit = (key: string, maxAttempts: number = 5): boolean => {
    const allowed = SecurityUtils.checkRateLimit(key, maxAttempts)
    
    if (!allowed) {
      SecurityUtils.logSecurityEvent('RATE_LIMIT_EXCEEDED', {
        key,
        maxAttempts,
        timestamp: new Date().toISOString()
      })
    }
    
    return allowed
  }

  const logSecurityEvent = (event: string, details: any = {}) => {
    SecurityUtils.logSecurityEvent(event, details)
  }

  const contextValue: SecurityContextType = {
    csrfToken,
    validateInput,
    sanitizeInput,
    checkRateLimit,
    logSecurityEvent
  }

  return (
    <SecurityContext.Provider value={contextValue}>
      {children}
    </SecurityContext.Provider>
  )
}