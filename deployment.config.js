// Production Deployment Configuration
// Personal Journal MVP - Deployment Settings

export const deploymentConfig = {
  // Environment Configuration
  environment: 'production',
  platform: 'vercel',
  
  // Build Configuration
  build: {
    command: 'npm run build',
    outputDirectory: 'dist',
    nodeVersion: '18.x',
  },
  
  // Performance Optimization
  performance: {
    chunkSizeWarningLimit: 1000,
    enableGzip: true,
    enableBrotli: true,
    cacheControl: {
      static: 'public, max-age=31536000, immutable',
      html: 'public, max-age=0, must-revalidate',
    },
  },
  
  // Security Configuration
  security: {
    headers: {
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
    csp: {
      'default-src': "'self'",
      'script-src': "'self' 'unsafe-inline'",
      'style-src': "'self' 'unsafe-inline'",
      'img-src': "'self' data: https:",
      'connect-src': "'self' https://*.supabase.co",
    },
  },
  
  // Monitoring Configuration
  monitoring: {
    enableErrorTracking: true,
    enablePerformanceMonitoring: true,
    enableAnalytics: true,
    healthCheckEndpoint: '/health',
  },
  
  // Database Configuration
  database: {
    provider: 'supabase',
    enableConnectionPooling: true,
    maxConnections: 10,
    enableRLS: true,
  },
  
  // Backup Configuration
  backup: {
    enableAutomaticBackups: true,
    backupFrequency: 'daily',
    retentionPeriod: '30 days',
  },
  
  // SSL Configuration
  ssl: {
    enabled: true,
    enforceHttps: true,
    hsts: true,
  },
};

export default deploymentConfig;