import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AndroidPreviewShell } from './components/AndroidPreviewShell.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <AndroidPreviewShell>
    <App />
  </AndroidPreviewShell>
);
