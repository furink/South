import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import { App } from './App';
import { CalcWidgetWindow } from './components/CalcWidgetWindow';
import { useThemeStore } from './stores/useThemeStore';

useThemeStore.getState().hydrateTheme();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Elemento raiz da aplicação não encontrado.');
}

const isCalcWidget =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('widget') === 'calc';

createRoot(rootElement).render(
  <StrictMode>
    {isCalcWidget ? <CalcWidgetWindow /> : <App />}
  </StrictMode>,
);
