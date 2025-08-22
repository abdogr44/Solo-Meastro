import { Toaster } from 'sonner';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './stores/authStore';
import { useEffect } from 'react';
import { supabase } from './lib/supabase';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Journal from './pages/Journal';
import Settings from './pages/Settings';
import { errorTracker } from './services/errorTracking';
import { analytics } from './services/analytics';
import { logger } from './services/logging';
import { performanceMonitor } from './services/performance';

export default function App() {
  const { user, setUser } = useAuthStore();

  useEffect(() => {
    // Initialize services
    errorTracker.initialize();
    analytics.initialize();
    
    // Mark app initialization for performance tracking
    performanceMonitor.mark('app-init-start');
    
    logger.info('app', 'Application started', {
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_IN' && session) {
          setUser(session.user);
          analytics.trackEvent('user_login', {
            user_id: session.user.id,
            method: 'supabase'
          });
          logger.info('auth', 'User signed in', {
            user_id: session.user.id,
            email: session.user.email
          });
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
          analytics.trackEvent('user_logout');
          logger.info('auth', 'User signed out');
        }
      }
    );

    // Mark app initialization complete
    performanceMonitor.mark('app-init-complete');
    performanceMonitor.measure('app-initialization', 'app-init-start', 'app-init-complete');

    return () => {
      subscription.unsubscribe();
    };
  }, [setUser]);

  return (
    <Router>
      <Toaster position="top-right" />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route 
          path="/dashboard" 
          element={user ? <Dashboard /> : <Navigate to="/login" />} 
        />
        <Route 
          path="/journal" 
          element={user ? <Journal /> : <Navigate to="/login" />} 
        />
        <Route 
          path="/settings" 
          element={user ? <Settings /> : <Navigate to="/login" />} 
        />
        <Route 
          path="/" 
          element={user ? <Navigate to="/dashboard" /> : <Navigate to="/login" />} 
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}
