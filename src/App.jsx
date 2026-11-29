import { useCallback, useState } from 'react'
import Header from './components/Header.jsx'
import Arena from './components/Arena.jsx'
import BattleDex from './components/BattleDex.jsx'
import MockPanel from './components/MockPanel.jsx'
import { USING_MOCKS } from './api/index.js'
import { useCooldown } from './hooks/useCooldown.js'

export default function App() {
  const [dexOpen, setDexOpen] = useState(false)
  // Shared by the Arena's Fight button and the BattleDex re-fight button.
  const cooldown = useCooldown()
  const [fighting, setFighting] = useState(false)
  // A re-fight picked in the BattleDex: { names: [a, b] }. A new object each
  // time, so picking the same pair again still starts a fight.
  const [refight, setRefight] = useState(null)

  const handleRefight = useCallback((names) => {
    setDexOpen(false)
    setRefight({ names })
  }, [])

  return (
    <div className="app">
      {/* Twinkling night sky and neon grid floor behind the windows (decoration only). */}
      <div className="app-sky" aria-hidden="true" />
      <div className="app-floor" aria-hidden="true" />
      <Header onOpenDex={() => setDexOpen(true)} />
      <main className="app-main">
        <Arena cooldown={cooldown} refight={refight} onFightingChange={setFighting} />
      </main>
      {/* The BattleDex is a modal opened from the header, so the Arena owns the page. */}
      <BattleDex
        open={dexOpen}
        onClose={() => setDexOpen(false)}
        cooldown={cooldown}
        fighting={fighting}
        onRefight={handleRefight}
      />
      <footer className="app-footer">
        <span className="app-footer__text">Battleground · verdicts and art are AI generated</span>
        {/* Failure switches for the mock API: only with `npm run dev:mock`, never in production. */}
        {USING_MOCKS && <MockPanel />}
      </footer>
    </div>
  )
}
