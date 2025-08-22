#!/usr/bin/env node

/**
 * Production Deployment Validation Script
 * Personal Journal MVP - Post-Deployment Health Checks
 */

import https from 'https';
import http from 'http';

const PRODUCTION_URL = 'https://traeo8hkxkhn-ejjqsfdcu-abdogr44-gmailcoms-projects.vercel.app';
const TIMEOUT = 10000; // 10 seconds

class DeploymentValidator {
  constructor() {
    this.results = {
      healthCheck: false,
      responseTime: 0,
      statusCode: 0,
      securityHeaders: {},
      contentValidation: false,
      errors: []
    };
  }

  async validateDeployment() {
    console.log('🚀 Starting Production Deployment Validation...');
    console.log(`📍 Target URL: ${PRODUCTION_URL}`);
    console.log('=' .repeat(60));

    try {
      await this.performHealthCheck();
      await this.validateSecurityHeaders();
      await this.validateContent();
      
      this.generateReport();
    } catch (error) {
      console.error('❌ Validation failed:', error.message);
      this.results.errors.push(error.message);
    }
  }

  performHealthCheck() {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      
      const request = https.get(PRODUCTION_URL, { timeout: TIMEOUT }, (response) => {
        this.results.responseTime = Date.now() - startTime;
        this.results.statusCode = response.statusCode;
        
        if (response.statusCode === 200) {
          this.results.healthCheck = true;
          console.log('✅ Health Check: PASSED');
          console.log(`⏱️  Response Time: ${this.results.responseTime}ms`);
          console.log(`📊 Status Code: ${this.results.statusCode}`);
        } else {
          console.log(`❌ Health Check: FAILED (Status: ${response.statusCode})`);
          this.results.errors.push(`Unexpected status code: ${response.statusCode}`);
        }
        
        resolve();
      });

      request.on('timeout', () => {
        request.destroy();
        this.results.errors.push('Request timeout');
        console.log('❌ Health Check: TIMEOUT');
        resolve();
      });

      request.on('error', (error) => {
        this.results.errors.push(`Network error: ${error.message}`);
        console.log('❌ Health Check: NETWORK ERROR');
        resolve();
      });
    });
  }

  validateSecurityHeaders() {
    return new Promise((resolve) => {
      const request = https.get(PRODUCTION_URL, (response) => {
        const headers = response.headers;
        
        console.log('\n🔒 Security Headers Validation:');
        
        const securityHeaders = {
          'x-frame-options': 'DENY',
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'strict-origin-when-cross-origin'
        };

        let securityScore = 0;
        const totalHeaders = Object.keys(securityHeaders).length;

        for (const [header, expectedValue] of Object.entries(securityHeaders)) {
          const actualValue = headers[header];
          this.results.securityHeaders[header] = actualValue;
          
          if (actualValue && actualValue.toLowerCase() === expectedValue.toLowerCase()) {
            console.log(`✅ ${header}: ${actualValue}`);
            securityScore++;
          } else {
            console.log(`❌ ${header}: ${actualValue || 'MISSING'} (Expected: ${expectedValue})`);
            this.results.errors.push(`Missing or incorrect security header: ${header}`);
          }
        }

        console.log(`🛡️  Security Score: ${securityScore}/${totalHeaders}`);
        resolve();
      });

      request.on('error', () => {
        console.log('❌ Security Headers: VALIDATION FAILED');
        resolve();
      });
    });
  }

  validateContent() {
    return new Promise((resolve) => {
      const request = https.get(PRODUCTION_URL, (response) => {
        let data = '';
        
        response.on('data', (chunk) => {
          data += chunk;
        });

        response.on('end', () => {
          console.log('\n📄 Content Validation:');
          
          const contentChecks = [
            { name: 'HTML Document', test: () => data.toLowerCase().includes('<!doctype html>') },
            { name: 'React App Mount', test: () => data.includes('id="root"') },
            { name: 'Title Tag', test: () => data.includes('<title>') },
            { name: 'Meta Viewport', test: () => data.includes('name="viewport"') },
            { name: 'CSS Assets', test: () => data.includes('.css') },
            { name: 'JS Assets', test: () => data.includes('.js') }
          ];

          let contentScore = 0;
          
          contentChecks.forEach(check => {
            if (check.test()) {
              console.log(`✅ ${check.name}: FOUND`);
              contentScore++;
            } else {
              console.log(`❌ ${check.name}: MISSING`);
              this.results.errors.push(`Content validation failed: ${check.name}`);
            }
          });

          this.results.contentValidation = contentScore === contentChecks.length;
          console.log(`📊 Content Score: ${contentScore}/${contentChecks.length}`);
          
          resolve();
        });
      });

      request.on('error', () => {
        console.log('❌ Content Validation: FAILED');
        resolve();
      });
    });
  }

  generateReport() {
    console.log('\n' + '='.repeat(60));
    console.log('📋 DEPLOYMENT VALIDATION REPORT');
    console.log('='.repeat(60));
    
    const overallStatus = this.results.healthCheck && 
                         this.results.contentValidation && 
                         this.results.errors.length === 0;
    
    console.log(`🎯 Overall Status: ${overallStatus ? '✅ PASSED' : '❌ FAILED'}`);
    console.log(`🏥 Health Check: ${this.results.healthCheck ? '✅ PASSED' : '❌ FAILED'}`);
    console.log(`📄 Content Validation: ${this.results.contentValidation ? '✅ PASSED' : '❌ FAILED'}`);
    console.log(`⏱️  Response Time: ${this.results.responseTime}ms`);
    console.log(`📊 HTTP Status: ${this.results.statusCode}`);
    
    if (this.results.errors.length > 0) {
      console.log('\n🚨 Issues Found:');
      this.results.errors.forEach((error, index) => {
        console.log(`   ${index + 1}. ${error}`);
      });
    }
    
    console.log('\n🔗 Production URL:', PRODUCTION_URL);
    console.log('📅 Validation Time:', new Date().toISOString());
    console.log('='.repeat(60));
    
    if (overallStatus) {
      console.log('🎉 Deployment validation completed successfully!');
      console.log('✨ Your Personal Journal MVP is live and ready for users!');
    } else {
      console.log('⚠️  Deployment validation found issues that need attention.');
      process.exit(1);
    }
  }
}

// Run validation
const validator = new DeploymentValidator();
validator.validateDeployment().catch(console.error);

export default DeploymentValidator;