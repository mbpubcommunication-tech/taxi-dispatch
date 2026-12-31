import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter-tight/700.css';
import '@fontsource/inter-tight/800.css';
import 'leaflet/dist/leaflet.css';
import './styles.css';
import App from './App';
import { ConfirmHost } from './components/Confirm';

createRoot(document.getElementById('root')).render(<><App /><ConfirmHost /></>);
