import { useRef, useState } from 'react';
import { messages } from '../messages';

/* Invisible buttons that follow the glowing lilies, and the card they open. */
export default function Messages({ inside, progress, spotRefs, onRead }) {
  const dialogRef = useRef(null);
  const [lily, setLily] = useState(0);
  const unread = progress.slots.slice(progress.read);
  const message = messages[progress.read] ?? '';
  // the last message leaves the card: its first sentence large, the rest beneath
  const finale = progress.read === messages.length - 1;
  const [, title, rest] = message.match(/^(.+?[.!?])\s+(.+)$/s) ?? [null, message, ''];

  return (
    <>
      {inside &&
        unread.map((i, depth) => (
          <button
            key={i}
            ref={(element) => {
              spotRefs.current[i] = element;
            }}
            type="button"
            className="lily-spot"
            // nearer lilies lie on top
            style={{ zIndex: 10 + unread.length - depth }}
            aria-label={`Glowing lily ${depth + 1} of ${unread.length}`}
            onClick={() => {
              setLily(i);
              dialogRef.current.showModal();
            }}
          />
        ))}
      <dialog
        ref={dialogRef}
        className={`note${finale ? ' finale' : ''}`}
        onClose={() => onRead(lily)}
        // a double tap on a lily must not close the message it has just opened
        onClick={(event) => event.detail < 2 && event.currentTarget.close()}
      >
        <div className="note-body">
          {finale ? (
            <>
              <h1>{title}</h1>
              {rest && <p>{rest}</p>}
            </>
          ) : (
            <p>{message}</p>
          )}
        </div>
      </dialog>
    </>
  );
}
