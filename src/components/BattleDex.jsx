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
// Keyboard focus is never dropped: cancelling a delete returns focus to the
// Delete button, and deleting moves it to the BattleDex title and announces it.

const REGENERATE_MESSAGES = {
  ok: null,
  refused: 'The new art was refused. Kept the current art.',
  deleted: null,
}

function DexItem({ character, onDeleted }) {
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
      <div className={`dex-card${busy ? ' is-busy' : ''}`} aria-busy={busy}>
        <FighterCard name={character.name} image={character.image} small />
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

function BattleDexPanel({ onClose }) {
  const characters = useBattleDex()
  const count = characters.length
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
              <DexItem key={c.id} character={c} onDeleted={handleDeleted} />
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
export default function BattleDex({ open, onClose }) {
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
      {open && <BattleDexPanel onClose={onClose} />}
    </dialog>
  )
}
