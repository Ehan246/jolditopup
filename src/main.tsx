import { createRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthProvider } from './contexts/AuthContext.tsx';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';
import './index.css';
import {
  applyGlassEffectToDocument,
  applyThemeColorToDocument,
  getCachedThemeColor,
} from './utils/adminLogic';
import { getCachedGlassEffect } from './utils/storefrontCache';

applyThemeColorToDocument(getCachedThemeColor());
const cachedGlass = getCachedGlassEffect();
if (cachedGlass) {
  applyGlassEffectToDocument(cachedGlass);
}

createRoot(document.getElementById('root')!).render(
  <HelmetProvider>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </HelmetProvider>
);
