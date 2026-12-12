import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { SplitIdeWorkspace } from './core/workspace/SplitIdeWorkspace';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SplitIdeWorkspace />
  </StrictMode>
);
