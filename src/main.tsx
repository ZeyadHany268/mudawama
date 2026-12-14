import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { Capacitor } from '@capacitor/core';
import App from './App';
import { ErrorBoundary } from './ErrorBoundary';
import './styles.css';

// في التطبيق الأندرويد الملفات جوه الـAPK نفسها، فالـservice worker مش محتاجينه
// وبيبقى خطر: ممكن يخدّم نسخة قديمة من الويب بعد تحديث التطبيق.
if (Capacitor.isNativePlatform()) {
  navigator.serviceWorker?.getRegistrations?.().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
  if (typeof caches !== 'undefined') {
    caches.keys().then((keys) => keys.forEach((k) => void caches.delete(k))).catch(() => {});
  }
} else {
  registerSW({ immediate: true });
}


// زر الرجوع في أندرويد: لو إحنا مش على النهاردة، نرجع ليها بدل ما نقفل التطبيق.
(window as unknown as { __mudawamaBack?: () => boolean }).__mudawamaBack = () => {
  const hash = window.location.hash;
  if (hash && hash !== '#/' && hash !== '#') {
    window.location.hash = '#/';
    return true;
  }
  return false;
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
