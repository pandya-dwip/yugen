import './env/heightFog' // must patch fog chunks before any material compiles
import './jobs' // first: its workers run while everything else loads
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <App />, // no StrictMode: in development it builds the whole world twice
)
