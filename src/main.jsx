import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

import App from './App.jsx'
import './styles/index.css'

/*
 * Opt in to the v7 router behaviours now, so upgrading later is a version bump
 * rather than a behavioural change. Kept above the tree rather than inside the
 * JSX, because a bare comment in JSX position is rendered as literal text.
 */
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
