import { useEffect, useRef } from 'react'
import { TitleBar } from './Window.jsx'
import { AlertIcon, WarningIcon } from './icons.jsx'

// A modal "are you sure?" popup for destructive actions, styled as an arcade
// alert window. Built on the native <dialog>, so the browser traps focus inside
// it, Escape cancels, and the rest of the page can't be clicked while it's open.
// Focus starts on Cancel (the safe choice) and the caller decides where focus
// goes once it closes.
//
// Props:
//   open          whether the dialog is showing
//   title         title bar text
//   heading       the question, e.g. "Delete all fighters?"
//   message       one or two sentences explaining what will happen
//   confirmLabel  text of the destructive button
//   onConfirm     called when the destructive button is pressed
//   onCancel      called on Cancel or Escape

export default function ConfirmDialog({ open, title, heading, message, confirmLabel, onConfirm, onCancel }) {
  const dialogRef = useRef(null)
  const cancelRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      cancelRef.current?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className="pop confirm-dialog"
      aria-labelledby="confirm-dialog-heading"
      aria-describedby="confirm-dialog-message"
      onCancel={(e) => {
        // Escape: let React state close it, so open stays in sync.
        e.preventDefault()
        onCancel()
      }}
    >
      <TitleBar title={title} icon={<AlertIcon />} variant="alert" small heading="span" controls={[]} />
      <div className="pop__body">
        <WarningIcon className="pop__icon" />
        <div>
          <h2 id="confirm-dialog-heading" className="pop__title">{heading}</h2>
          <p id="confirm-dialog-message" className="pop__msg">{message}</p>
          <div className="pop__actions">
            <button type="button" className="btn btn--danger is-armed" onClick={onConfirm}>
              {confirmLabel}
            </button>
            <button ref={cancelRef} type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </dialog>
  )
}
