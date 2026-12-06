import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      console.info('[PWA] App pronto para funcionamento offline.');
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <>
    <App />
    <Toaster position="top-right" richColors closeButton />
  </>
);
