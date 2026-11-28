import { useEffect, useRef, useState } from 'react'
import FighterCard from './FighterCard.jsx'
import Window from './Window.jsx'
import { CheckIcon, VerdictIcon } from './icons.jsx'
import { useBattleDex } from '../hooks/useBattleDex.js'
import { saveFighter } from '../lib/fighters.js'
import { nameKey } from '../lib/validation.js'

// The finished result screen. Both fighters' cards, the winner
// highlighted, and the judge's reasoning.
//
// Reveal (CSS only, see "Winner card" in index.css):
//   1. both cards slide in face-down from their sides
//   2. each card flips over to show the fighter
//   3. the loser dims, the winner glows and the verdict fades in
// It only mounts once the verdict and both images are ready (status 'result'),
// so the reveal never starts early. Under reduced motion it shows the final
// state straight away.
//
// Each fighter has its own Save to BattleDex button. Nothing is saved
// unless the user presses it.

// "Saved" comes from the live BattleDex, so deleting the fighter from the grid
// brings the button back. While saving, presses are ignored; on failure the
// message shows and the button can be pressed again. If the button had focus,
// focus moves to "Saved" when it replaces the button, so it isn't lost.
function SaveButton({ fighter, isSaved }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const buttonRef = useRef(null)
  const savedRef = useRef(null)
  const moveFocus = useRef(false)

  useEffect(() => {
    if (isSaved && moveFocus.current) savedRef.current?.focus()
    moveFocus.current = false
  }, [isSaved])

  async function handleSave() {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      moveFocus.current = document.activeElement === buttonRef.current
      await saveFighter(fighter)
    } catch (err) {
      moveFocus.current = false
      console.error(`Could not save "${fighter.name}"`, err)
      setError(err.name === 'BattleDexFullError' ? err.message : 'Could not save this fighter. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const state = isSaved ? 'saved' : saving ? 'saving' : 'idle'

  return (
    <div className="save-fighter" aria-live="polite">
      {state === 'saved' ? (
        <span className="save-fighter__saved" ref={savedRef} tabIndex={-1}>
          <CheckIcon />
          Saved<span className="visually-hidden"> {fighter.name} to BattleDex</span>
        </span>
      ) : (
        <button
          ref={buttonRef}
          type="button"
          className="btn btn--ghost btn--sm save-fighter__btn"
          onClick={handleSave}
          aria-disabled={state === 'saving' || undefined}
          aria-busy={state === 'saving'}
          aria-label={`Save ${fighter.name} to BattleDex`}
        >
          {state === 'saving' ? 'Saving…' : 'Save to BattleDex'}
        </button>
      )}
      {error && <p className="save-fighter__error" role="alert">{error}</p>}
    </div>
  )
}

function RevealSlot({ fighter, isWinner, isSaved, side }) {
  return (
    <div className="winner-card__fighter">
      <div className={`reveal reveal--${side} ${isWinner ? 'reveal--winner' : 'reveal--loser'}`}>
        <div className="reveal__inner">
          <div className="reveal__face reveal__face--back card-back" aria-hidden="true" />
          <div className="reveal__face reveal__face--front">
            <FighterCard name={fighter.name} image={fighter.image} winner={isWinner} />
          </div>
        </div>
      </div>
      <SaveButton fighter={fighter} isSaved={isSaved} />
    </div>
  )
}

export default function WinnerCard({ result }) {
  const [a, b] = result.fighters
  const characters = useBattleDex()
  const isSaved = (f) => characters.some((c) => c.nameKey === nameKey(f.name))

  return (
    <div className="winner-card">
      <div className="winner-card__cards">
        <RevealSlot fighter={a} isWinner={a.name === result.winner} isSaved={isSaved(a)} side="left" />
        <span className="vs-badge vs-badge--large winner-card__vs" aria-hidden="true"><span>VS</span></span>
        <RevealSlot fighter={b} isWinner={b.name === result.winner} isSaved={isSaved(b)} side="right" />
      </div>

      <Window
        idle
        className="verdict winner-card__verdict"
        title="Verdict"
        titleId="verdict-title"
        heading="h3"
        icon={<VerdictIcon />}
        controls={['close']}
      >
        <p className="verdict__winner">
          <span className="verdict__label">Winner</span> {result.winner}
        </p>
        <p className="verdict__reasoning">{result.reasoning}</p>
      </Window>
    </div>
  )
}
