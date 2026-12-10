// Browser entry point (loaded by index.html): mounts the App component into #root and
// loads the global stylesheet. Exports nothing.
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>)
