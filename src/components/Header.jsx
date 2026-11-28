import { BoltIcon, DexIcon } from './icons.jsx'
import { useBattleDex } from '../hooks/useBattleDex.js'

export default function Header({ onOpenDex }) {
  const count = useBattleDex().length

  return (
    <header className="app-header">
      <div className="app-header__inner">
        <h1 className="logo">
          <span className="logo__mark" aria-hidden="true"><BoltIcon /></span>
          Battleground
        </h1>
        <p className="tagline">Two fighters enter. One verdict leaves.</p>
        <button type="button" className="btn dex-open" onClick={onOpenDex} aria-haspopup="dialog">
          <DexIcon className="dex-open__icon" />
          BattleDex
          <span className="pill">
            {count}
            <span className="visually-hidden"> {count === 1 ? 'fighter' : 'fighters'} saved</span>
          </span>
        </button>
      </div>
    </header>
  )
}
