#!/usr/bin/env node

/**
 * Production Deployment Script
 * Personal Journal MVP - Automated deployment with validation
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Configuration
const CONFIG = {
  buildDir: 'dist',
  requiredEnvVars: [
    'VITE_SUPABASE_URL',
    'VITE_SUPABASE_ANON_KEY'
  ],
  deploymentChecks: [
    'build-validation',
    'security-headers',
    'performance-audit',
    'accessibility-check'
  ]
};

// Utility functions
const log = {
  info: (msg) => console.log(`\x1b[36m[INFO]\x1b[0m ${msg}`),
  success: (msg) => console.log(`\x1b[32m[SUCCESS]\x1b[0m ${msg}`),
  warning: (msg) => console.log(`\x1b[33m[WARNING]\x1b[0m ${msg}`),
  error: (msg) => console.log(`\x1b[31m[ERROR]\x1b[0m ${msg}`)
};

const runCommand = (command, description) => {
  try {
    log.info(`${description}...`);
    execSync(command, { stdio: 'inherit' });
    log.success(`${description} completed`);
    return true;
  } catch (error) {
    log.error(`${description} failed: ${error.message}`);
    return false;
  }
};

// Pre-deployment checks
const preDeploymentChecks = () => {
  log.info('Running pre-deployment checks...');
  
  // Check if build directory exists and clean it
  if (fs.existsSync(CONFIG.buildDir)) {
    fs.rmSync(CONFIG.buildDir, { recursive: true, force: true });
    log.info('Cleaned existing build directory');
  }
  
  // Validate package.json
  const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  if (!packageJson.scripts.build) {
    log.error('Build script not found in package.json');
    process.exit(1);
  }
  
  // Check for required files
  const requiredFiles = ['src/main.tsx', 'index.html', 'vite.config.ts'];
  for (const file of requiredFiles) {
    if (!fs.existsSync(file)) {
      log.error(`Required file missing: ${file}`);
      process.exit(1);
    }
  }
  
  log.success('Pre-deployment checks passed');
};

// Environment validation
const validateEnvironment = () => {
  log.info('Validating environment configuration...');
  
  const missingVars = [];
  for (const envVar of CONFIG.requiredEnvVars) {
    if (!process.env[envVar]) {
      missingVars.push(envVar);
    }
  }
  
  if (missingVars.length > 0) {
    log.warning(`Missing environment variables: ${missingVars.join(', ')}`);
    log.warning('These should be configured in your deployment platform');
  } else {
    log.success('Environment variables validated');
  }
};

// Build optimization
const optimizedBuild = () => {
  log.info('Starting optimized production build...');
  
  // Set production environment
  process.env.NODE_ENV = 'production';
  
  // Run TypeScript check
  if (!runCommand('npm run check', 'TypeScript validation')) {
    process.exit(1);
  }
  
  // Run linting
  if (!runCommand('npm run lint', 'Code linting')) {
    log.warning('Linting issues found, but continuing with build');
  }
  
  // Run production build
  if (!runCommand('npm run build', 'Production build')) {
    process.exit(1);
  }
  
  log.success('Build completed successfully');
};

// Post-build validation
const postBuildValidation = () => {
  log.info('Running post-build validation...');
  
  // Check if build directory exists
  if (!fs.existsSync(CONFIG.buildDir)) {
    log.error('Build directory not found');
    process.exit(1);
  }
  
  // Check for essential files
  const essentialFiles = ['index.html', 'assets'];
  for (const file of essentialFiles) {
    const filePath = path.join(CONFIG.buildDir, file);
    if (!fs.existsSync(filePath)) {
      log.error(`Essential build file missing: ${file}`);
      process.exit(1);
    }
  }
  
  // Check bundle size
  const assetsDir = path.join(CONFIG.buildDir, 'assets');
  if (fs.existsSync(assetsDir)) {
    const files = fs.readdirSync(assetsDir);
    const jsFiles = files.filter(f => f.endsWith('.js'));
    const cssFiles = files.filter(f => f.endsWith('.css'));
    
    log.info(`Build contains ${jsFiles.length} JS files and ${cssFiles.length} CSS files`);
    
    // Check for large bundles (warning threshold: 1MB)
    for (const file of jsFiles) {
      const filePath = path.join(assetsDir, file);
      const stats = fs.statSync(filePath);
      const sizeInMB = stats.size / (1024 * 1024);
      
      if (sizeInMB > 1) {
        log.warning(`Large bundle detected: ${file} (${sizeInMB.toFixed(2)}MB)`);
      }
    }
  }
  
  log.success('Post-build validation completed');
};

// Security validation
const securityValidation = () => {
  log.info('Running security validation...');
  
  // Check for sensitive files in build
  const sensitivePatterns = ['.env', 'config.json', 'secrets'];
  const buildFiles = getAllFiles(CONFIG.buildDir);
  
  for (const file of buildFiles) {
    for (const pattern of sensitivePatterns) {
      if (file.includes(pattern)) {
        log.warning(`Potentially sensitive file in build: ${file}`);
      }
    }
  }
  
  log.success('Security validation completed');
};

// Helper function to get all files recursively
const getAllFiles = (dir) => {
  const files = [];
  const items = fs.readdirSync(dir);
  
  for (const item of items) {
    const fullPath = path.join(dir, item);
    if (fs.statSync(fullPath).isDirectory()) {
      files.push(...getAllFiles(fullPath));
    } else {
      files.push(fullPath);
    }
  }
  
  return files;
};

// Main deployment function
const deploy = async () => {
  try {
    log.info('🚀 Starting production deployment...');
    
    preDeploymentChecks();
    validateEnvironment();
    optimizedBuild();
    postBuildValidation();
    securityValidation();
    
    log.success('🎉 Deployment preparation completed successfully!');
    log.info('Build is ready for deployment to your hosting platform');
    
  } catch (error) {
    log.error(`Deployment failed: ${error.message}`);
    process.exit(1);
  }
};

// Run deployment if called directly
if (require.main === module) {
  deploy();
}

module.exports = { deploy, CONFIG };