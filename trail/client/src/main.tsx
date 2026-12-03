import { createRoot } from 'react-dom/client';
import './styles/system.css';
import './styles/pages.css';
import App from './App';
import { healthChecked } from './lib/scriptedBrain';

// Know whether the live tutor is up before the first chat can start.
// No StrictMode: it would start every tutor brain twice in development.
healthChecked.then(() => createRoot(document.getElementById('root') as HTMLElement).render(<App />));
