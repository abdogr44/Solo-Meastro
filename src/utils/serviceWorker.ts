// Service Worker registration and management utilities

// Check if service workers are supported
export const isServiceWorkerSupported = (): boolean => {
  return 'serviceWorker' in navigator;
};

// Register service worker
export const registerServiceWorker = async (): Promise<ServiceWorkerRegistration | null> => {
  if (!isServiceWorkerSupported()) {
    console.log('Service workers are not supported in this browser');
    return null;
  }

  try {
    const registration = await navigator.serviceWorker.register('/sw.js', {
      scope: '/'
    });

    console.log('Service Worker registered successfully:', registration);

    // Handle updates
    registration.addEventListener('updatefound', () => {
      const newWorker = registration.installing;
      if (newWorker) {
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            // New service worker is available
            console.log('New service worker available');
            // You could show a notification to the user here
          }
        });
      }
    });

    return registration;
  } catch (error) {
    console.error('Service Worker registration failed:', error);
    return null;
  }
};

// Unregister service worker
export const unregisterServiceWorker = async (): Promise<boolean> => {
  if (!isServiceWorkerSupported()) {
    return false;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration) {
      const result = await registration.unregister();
      console.log('Service Worker unregistered:', result);
      return result;
    }
    return false;
  } catch (error) {
    console.error('Service Worker unregistration failed:', error);
    return false;
  }
};

// Clear API cache
export const clearApiCache = (): void => {
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: 'CLEAR_CACHE'
    });
  }
};

// Force service worker update
export const updateServiceWorker = (): void => {
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: 'SKIP_WAITING'
    });
  }
};

// Get cache size information
export const getCacheInfo = async (): Promise<{
  staticCacheSize: number;
  apiCacheSize: number;
  totalSize: number;
}> => {
  if (!('caches' in window)) {
    return { staticCacheSize: 0, apiCacheSize: 0, totalSize: 0 };
  }

  try {
    const cacheNames = await caches.keys();
    let staticCacheSize = 0;
    let apiCacheSize = 0;

    for (const cacheName of cacheNames) {
      const cache = await caches.open(cacheName);
      const requests = await cache.keys();
      
      for (const request of requests) {
        const response = await cache.match(request);
        if (response) {
          const size = parseInt(response.headers.get('content-length') || '0', 10);
          
          if (cacheName.includes('api')) {
            apiCacheSize += size;
          } else {
            staticCacheSize += size;
          }
        }
      }
    }

    return {
      staticCacheSize,
      apiCacheSize,
      totalSize: staticCacheSize + apiCacheSize
    };
  } catch (error) {
    console.error('Failed to get cache info:', error);
    return { staticCacheSize: 0, apiCacheSize: 0, totalSize: 0 };
  }
};

// Format bytes to human readable format
export const formatBytes = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

// Check if app is running from cache (offline)
export const isRunningFromCache = (): boolean => {
  return !navigator.onLine && 'serviceWorker' in navigator;
};

// Listen for online/offline events
export const setupNetworkListeners = (callbacks: {
  onOnline?: () => void;
  onOffline?: () => void;
}): (() => void) => {
  const handleOnline = () => {
    console.log('App is back online');
    callbacks.onOnline?.();
  };

  const handleOffline = () => {
    console.log('App is offline');
    callbacks.onOffline?.();
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  // Return cleanup function
  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
};