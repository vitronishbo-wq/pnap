import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/shared/AppErrorBoundary';
import { initPwaAutoUpdate } from './services/pwaAutoUpdate';
import './index.css';

initPwaAutoUpdate();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
