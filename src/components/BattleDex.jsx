import { useEffect, useRef, useState } from 'react'
import FighterCard from './FighterCard.jsx'
import Window from './Window.jsx'
import { CloseIcon, DexIcon } from './icons.jsx'
import { useBattleDex } from '../hooks/useBattleDex.js'
import { regenerateFighter } from '../lib/fighters.js'
import { deleteAllCharacters, deleteCharacter } from '../lib/storage.js'
import { formatCountdown } from '../lib/time.js'
import ConfirmDialog from './ConfirmDialog.jsx'

// The saved fighters. Each one can have its art regenerated or be deleted
// (after an inline confirmation). The grid updates live as fighters are saved
// from the winner card.
//
// Re-fight: pick two saved fighters and press Fight! in the toolbar. The
// BattleDex closes and the Arena runs the fight with their saved art, so a
// re-fight is only a verdict call.
//
// Keyboard focus is never dropped: cancelling a delete returns focus to the
// Delete button, and deleting moves it to the BattleDex title and announces it.

const REGENERATE_MESSAGES = {
  ok: null,
  refused: 'The new art was refused. Kept the current art.',
  deleted: null,
}

function DexItem({ character, onDeleted, pick, canPick, onTogglePick }) {
  // idle | confirming | regenerating
  const [mode, setMode] = useState('idle')
  const [message, setMessage] = useState(null)

  const deleteRef = useRef(null)
  const refocusDelete = useRef(false)

  useEffect(() => {
    if (mode === 'idle' && refocusDelete.current) deleteRef.current?.focus()
    refocusDelete.current = false
  }, [mode])

  async function handleRegenerate() {
    if (mode === 'regenerating') return
    setMode('regenerating')
    setMessage(null)
    try {
      const outcome = await regenerateFighter(character)
      setMessage(REGENERATE_MESSAGES[outcome])
    } catch (err) {
      console.error(`Could not regenerate "${character.name}"`, err)
      setMessage(
        err.name === 'BattleDexFullError' ? err.message
        : err.name === 'RateLimitError' ? `New art is on cooldown. Try again in ${formatCountdown(err.retryAfter)}.`
        : 'Could not regenerate the art. Try again.',
      )
    } finally {
      setMode('idle')
    }
  }

  function handleDelete() {
    deleteCharacter(character.id)
    // The item unmounts once the BattleDex updates; the parent moves focus.
    onDeleted(character.name)
  }

  const busy = mode === 'regenerating'

  return (
    <li className="dex-grid__item">
      <div className={`dex-card${busy ? ' is-busy' : ''}${pick ? ' is-picked' : ''}`} aria-busy={busy}>
        <FighterCard name={character.name} image={character.image} small />
        {pick && <span className="dex-card__pick-badge" aria-hidden="true">{pick}</span>}
        {busy && (
          <div className="dex-card__overlay" aria-hidden="true">
            <span>Painting…</span>
          </div>
        )}
      </div>

      {mode === 'confirming' ? (
        <div className="dex-grid__actions dex-grid__actions--confirm" role="group" aria-label={`Delete ${character.name}?`}>
          <span className="dex-grid__confirm-text">Delete?</span>
          <button type="button" className="btn btn--danger btn--sm is-armed" onClick={handleDelete}>
            Delete
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              refocusDelete.current = true
              setMode('idle')
            }}
            autoFocus
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="dex-grid__actions">
          <button
            type="button"
            className={`btn btn--sm dex-grid__pick${pick ? ' is-picked' : ''}`}
            onClick={onTogglePick}
            aria-pressed={Boolean(pick)}
            disabled={!pick && !canPick}
            aria-label={pick
              ? `${character.name}: picked as fighter ${pick} for a re-fight`
              : `Pick ${character.name} for a re-fight`}
          >
            {pick ? `Picked · ${pick}` : 'Pick'}
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={handleRegenerate}
            aria-disabled={busy || undefined}
            aria-label={`Regenerate art for ${character.name}`}
          >
            {busy ? 'Regenerating…' : 'Regenerate'}
          </button>
          <button
            ref={deleteRef}
            type="button"
            className="btn btn--danger btn--sm"
            onClick={() => setMode('confirming')}
            disabled={busy}
            aria-label={`Delete ${character.name}`}
          >
            Delete
          </button>
        </div>
      )}

      <p className="dex-grid__message" role="status">{message}</p>
    </li>
  )
}

// The re-fight bar: shows the two picks and starts the fight. Blocked while a
// fight is running or the cooldown is counting down.
function RefightBar({ picked, cooldown, fighting, onFight }) {
  const ready = picked.length === 2
  const blocked = fighting || cooldown.active
  const label = fighting ? 'Fighting…'
    : cooldown.active ? `Next fight in ${formatCountdown(cooldown.secondsLeft)}`
    : 'Fight!'

  return (
    <div className="refight" role="group" aria-labelledby="refight-title">
      <p id="refight-title" className="refight__title">Re-fight</p>
      <p className="refight__picks" aria-live="polite">
        {picked.length === 0 && 'Pick 2 fighters below.'}
        {picked.length === 1 && <><strong>{picked[0].name}</strong> vs … pick 1 more</>}
        {ready && <><strong>{picked[0].name}</strong> vs <strong>{picked[1].name}</strong></>}
      </p>
      <button
        type="button"
        className={`btn btn--primary btn--sm refight__go${cooldown.active && !fighting ? ' is-cooling' : ''}`}
        onClick={() => ready && !blocked && onFight()}
        disabled={!ready}
        aria-disabled={blocked || undefined}
      >
        {label}
      </button>
    </div>
  )
}

function BattleDexPanel({ onClose, cooldown, fighting, onRefight }) {
  const characters = useBattleDex()
  const count = characters.length
  // Picked fighter ids, in pick order. Deleted fighters drop out.
  const [pickedIds, setPickedIds] = useState([])
  const picked = pickedIds.map((id) => characters.find((c) => c.id === id)).filter(Boolean)

  function togglePick(id) {
    setPickedIds((ids) => {
      const live = ids.filter((i) => characters.some((c) => c.id === i))
      if (live.includes(id)) return live.filter((i) => i !== id)
      return live.length < 2 ? [...live, id] : live
    })
  }
  const titleRef = useRef(null)
  const deleteAllRef = useRef(null)
  const [announcement, setAnnouncement] = useState('')
  const [confirmingAll, setConfirmingAll] = useState(false)

  function handleDeleted(name) {
    setAnnouncement(`Deleted ${name} from the BattleDex.`)
    titleRef.current?.focus()
  }

  // Focus can't leave a modal dialog while it's open, so it's moved once the
  // dialog has closed (this effect runs after ConfirmDialog closes it).
  const focusAfterClose = useRef(null)
  useEffect(() => {
    if (!confirmingAll && focusAfterClose.current) {
      focusAfterClose.current.current?.focus()
      focusAfterClose.current = null
    }
  }, [confirmingAll])

  function handleDeleteAll() {
    const deleted = deleteAllCharacters()
    setAnnouncement(`Deleted all ${deleted} ${deleted === 1 ? 'fighter' : 'fighters'} from the BattleDex.`)
    // The Delete all button goes away with the fighters, so focus goes to the title.
    focusAfterClose.current = titleRef
    setConfirmingAll(false)
  }

  function cancelDeleteAll() {
    focusAfterClose.current = deleteAllRef
    setConfirmingAll(false)
  }

  return (
    <Window
      idle
      className="battledex"
      title="BattleDex"
      titleId="battledex-title"
      titleRef={titleRef}
      icon={<DexIcon />}
      controls={[]}
      extra={
        <>
          <span className="pill">{count} {count === 1 ? 'fighter' : 'fighters'}</span>
          <button type="button" className="bar__close" onClick={onClose} aria-label="Close BattleDex">
            <CloseIcon />
          </button>
        </>
      }
    >
      {count === 0 ? (
        <div className="empty-state">
          <div className="empty-state__card card-back" aria-hidden="true" />
          <p className="empty-state__title">No fighters saved yet</p>
          <p>Run a fight, then press <strong>Save to BattleDex</strong> under a fighter to keep them here.</p>
        </div>
      ) : (
        <>
          <div className="dex-toolbar">
            {count >= 2 ? (
              <RefightBar
                picked={picked}
                cooldown={cooldown}
                fighting={fighting}
                onFight={() => onRefight([picked[0].name, picked[1].name])}
              />
            ) : (
              <p className="refight__hint">Save one more fighter to re-fight from the BattleDex.</p>
            )}
            <button
              ref={deleteAllRef}
              type="button"
              className="btn btn--danger btn--sm"
              onClick={() => setConfirmingAll(true)}
              aria-haspopup="dialog"
            >
              Delete all
            </button>
          </div>
          <ul className="dex-grid">
            {characters.map((c) => (
              <DexItem
                key={c.id}
                character={c}
                onDeleted={handleDeleted}
                pick={picked.findIndex((p) => p.id === c.id) + 1 || null}
                canPick={picked.length < 2}
                onTogglePick={() => togglePick(c.id)}
              />
            ))}
          </ul>
        </>
      )}
      <p className="visually-hidden" role="status">{announcement}</p>
      <ConfirmDialog
        open={confirmingAll && count > 0}
        title="Delete all"
        heading={`Delete all ${count} ${count === 1 ? 'fighter' : 'fighters'}?`}
        message="Every saved fighter and their card art will be removed from the BattleDex. This can't be undone."
        confirmLabel="Delete all"
        onConfirm={handleDeleteAll}
        onCancel={cancelDeleteAll}
      />
    </Window>
  )
}

// The BattleDex lives in a modal opened from the header. Built on the native
// <dialog>: the browser traps focus inside, Escape closes it, and focus goes
// back to the header button when it closes. Clicking the backdrop closes it too.
// The panel only mounts while open, so it starts fresh each time.
export default function BattleDex({ open, onClose, cooldown, fighting, onRefight }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className="dex-dialog"
      aria-labelledby="battledex-title"
      onCancel={(e) => {
        // React passes the nested Delete all dialog's cancel up the tree too;
        // only handle Escape when it's aimed at this dialog.
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        // A click on the dialog element itself (not its content) is the backdrop.
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {open && (
        <BattleDexPanel onClose={onClose} cooldown={cooldown} fighting={fighting} onRefight={onRefight} />
      )}
    </dialog>
  )
}
