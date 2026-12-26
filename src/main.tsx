import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/nunito';
import '@fontsource/caveat-brush/400.css';
import '@fontsource/kalam/latin-400.css';
import '@fontsource/patrick-hand/latin-400.css';
import '@fontsource/mynerve/latin-400.css';
import '@fontsource/marck-script/latin-400.css';
import '@fontsource/reenie-beanie/latin-400.css';
import './styles/global.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
