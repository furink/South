import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import { App } from './App';
import { CalcWidgetWindow } from './components/CalcWidgetWindow';
import { ValueWidgetWindow } from './components/ValueWidgetWindow';
import { useThemeStore } from './stores/useThemeStore';

useThemeStore.getState().hydrateTheme();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Elemento raiz da aplicação não encontrado.');
}

const widgetParam =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('widget')
    : null;

createRoot(rootElement).render(
  <StrictMode>
    {widgetParam === 'calc' ? (
      <CalcWidgetWindow />
    ) : widgetParam === 'value' ? (
      <ValueWidgetWindow />
    ) : (
      <App />
    )}
  </StrictMode>,
);
