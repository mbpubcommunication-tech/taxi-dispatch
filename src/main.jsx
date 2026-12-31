import './polyfills';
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
import Splash from './components/Splash';

class ErrorBoundary extends React.Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="center-col" style={{ minHeight: '100%', justifyContent: 'center', textAlign: 'center' }}>
        <h2>Un problème est survenu</h2>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, maxWidth: 520 }}>{String(this.state.err?.stack || this.state.err).slice(0, 800)}</pre>
        <button className="btn dark" onClick={() => location.reload()}>Recharger</button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')).render(<ErrorBoundary><App /><ConfirmHost /><Splash /></ErrorBoundary>);
