import React from 'react'
import { RefreshCw } from 'lucide-react'

interface LoadingSpinnerProps {
  message?: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export default function LoadingSpinner({ 
  message = 'Loading...', 
  size = 'md',
  className = '' 
}: LoadingSpinnerProps) {
  const sizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-6 w-6', 
    lg: 'h-8 w-8'
  }

  const textSizeClasses = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-lg'
  }

  return (
    <div className={`min-h-screen bg-gradient-to-br from-purple-50 to-blue-50 flex items-center justify-center ${className}`}>
      <div className="flex items-center space-x-2">
        <RefreshCw className={`${sizeClasses[size]} animate-spin text-purple-600`} />
        <span className={`${textSizeClasses[size]} text-gray-600`}>{message}</span>
      </div>
    </div>
  )
}

// Export a minimal version for inline use
export function InlineSpinner({ size = 'sm' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-6 w-6',
    lg: 'h-8 w-8'
  }

  return (
    <RefreshCw className={`${sizeClasses[size]} animate-spin text-purple-600`} />
  )
}