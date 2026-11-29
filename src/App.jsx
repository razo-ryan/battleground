import { useState } from 'react'
import Header from './components/Header.jsx'
import Arena from './components/Arena.jsx'
import BattleDex from './components/BattleDex.jsx'
import MockPanel from './components/MockPanel.jsx'
import { USING_MOCKS } from './api/index.js'

export default function App() {
  const [dexOpen, setDexOpen] = useState(false)

  return (
    <div className="app">
      {/* Twinkling night sky and neon grid floor behind the windows (decoration only). */}
      <div className="app-sky" aria-hidden="true" />
      <div className="app-floor" aria-hidden="true" />
      <Header onOpenDex={() => setDexOpen(true)} />
      <main className="app-main">
        <Arena />
      </main>
      {/* The BattleDex is a modal opened from the header, so the Arena owns the page. */}
      <BattleDex open={dexOpen} onClose={() => setDexOpen(false)} />
      <footer className="app-footer">
        <span className="app-footer__text">Battleground · verdicts and art are AI generated</span>
        {/* Failure switches for the mock API: only with `npm run dev:mock`, never in production. */}
        {USING_MOCKS && <MockPanel />}
      </footer>
    </div>
  )
}
