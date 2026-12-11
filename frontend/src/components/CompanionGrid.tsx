import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import type { Companion, Thread } from '../lib/types';
import { activeCompanionId, getThreads, listCompanions, setActiveCompanionId } from '../lib/api';
import { loadCompanionOrder, moveCompanion, persistCompanionOrder } from '../lib/companion-order';
import { greetingForHour, isCurrentResumeRequest, selectLatestThread } from '../lib/home';
import { readCanonicalUserName } from '../lib/user-name';
import Avatar from './ui/Avatar';
import Surface from './ui/Surface';
import QuickResumeCard, { type ResumeState } from './QuickResumeCard';

interface CompanionGridProps {
  onOpenCompanion: (companionId: number) => void;
  onResumeThread: (companionId: number, thread: Thread) => void;
  onAddCompanion: () => void;
}

export default function CompanionGrid({ onOpenCompanion, onResumeThread, onAddCompanion }: CompanionGridProps) {
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [selectedId, setSelectedId] = useState(() => activeCompanionId());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resumeState, setResumeState] = useState<ResumeState>({ status: 'loading' });
  const [displayName] = useState(() => readCanonicalUserName());
  const [arranging, setArranging] = useState(false);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [arrangementStatus, setArrangementStatus] = useState('');
  const resumeRequest = useRef(0);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClick = useRef(false);
  const pointerSession = useRef<{
    pointerId: number;
    companionId: number;
    startX: number;
    startY: number;
    dragging: boolean;
    element: HTMLElement;
  } | null>(null);

  const clearLongPressTimer = () => {
    if (longPressTimer.current === null) return;
    clearTimeout(longPressTimer.current);
    longPressTimer.current = null;
  };

  const releasePointer = () => {
    const session = pointerSession.current;
    pointerSession.current = null;
    if (session?.element.hasPointerCapture(session.pointerId)) {
      session.element.releasePointerCapture(session.pointerId);
    }
  };

  useEffect(() => {
    let active = true;
    listCompanions()
      .then((rows) => {
        if (!active) return;
        const safeRows = Array.isArray(rows) ? rows : [];
        const orderedRows = loadCompanionOrder(safeRows);
        setCompanions(orderedRows);
        persistCompanionOrder(orderedRows.map((companion) => companion.id));
        if (safeRows.length && !safeRows.some((companion) => companion.id === activeCompanionId())) {
          const fallbackId = orderedRows[0]?.id ?? safeRows[0].id;
          setActiveCompanionId(fallbackId);
          setSelectedId(fallbackId);
        }
        setLoading(false);
      })
      .catch((cause) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : 'Failed to load companions');
        setLoading(false);
      });
    return () => {
      active = false;
      clearLongPressTimer();
      releasePointer();
    };
  }, []);

  useEffect(() => {
    if (loading || error || !companions.some((companion) => companion.id === selectedId)) return;
    const requestNumber = ++resumeRequest.current;
    const requestedCompanionId = selectedId;
    getThreads()
      .then((rows) => {
        if (!isCurrentResumeRequest(requestedCompanionId, activeCompanionId(), requestNumber, resumeRequest.current)) return;
        const latest = selectLatestThread(Array.isArray(rows) ? rows : []);
        setResumeState(latest ? { status: 'ready', thread: latest } : { status: 'empty' });
      })
      .catch(() => {
        if (!isCurrentResumeRequest(requestedCompanionId, activeCompanionId(), requestNumber, resumeRequest.current)) return;
        setResumeState({ status: 'error' });
      });
    return () => {
      if (resumeRequest.current === requestNumber) resumeRequest.current += 1;
    };
  }, [companions, error, loading, selectedId]);

  const pickCompanion = (id: number) => {
    setActiveCompanionId(id);
    setSelectedId(id);
    onOpenCompanion(id);
  };

  const resumeThread = (thread: Thread) => {
    setActiveCompanionId(selectedId);
    onResumeThread(selectedId, thread);
  };

  const selectedCompanion = companions.find((companion) => companion.id === selectedId);

  const saveOrder = (next: readonly Companion[]) => {
    persistCompanionOrder(next.map((companion) => companion.id));
  };

  const moveToIndex = (companionId: number, targetIndex: number) => {
    const next = moveCompanion(companions, companionId, targetIndex);
    const moved = next.find((companion) => companion.id === companionId);
    const finalIndex = next.findIndex((companion) => companion.id === companionId);
    setCompanions(next);
    saveOrder(next);
    if (moved && finalIndex >= 0) setArrangementStatus(`${moved.name} moved to position ${finalIndex + 1} of ${next.length}.`);
  };

  const startPointerInteraction = (companionId: number, event: ReactPointerEvent<HTMLElement>) => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;

    clearLongPressTimer();
    suppressClick.current = false;
    const element = event.currentTarget;
    pointerSession.current = {
      pointerId: event.pointerId,
      companionId,
      startX: event.clientX,
      startY: event.clientY,
      dragging: arranging,
      element,
    };

    if (arranging) {
      suppressClick.current = true;
      setDraggedId(companionId);
      element.setPointerCapture(event.pointerId);
      return;
    }

    longPressTimer.current = setTimeout(() => {
      const session = pointerSession.current;
      if (!session || session.pointerId !== event.pointerId) return;
      session.dragging = true;
      suppressClick.current = true;
      setDraggedId(companionId);
      setArrangementStatus('Arrangement mode started. Drag companions or use the arrow keys, then choose Done.');
      if (element.isConnected) element.setPointerCapture(event.pointerId);
      longPressTimer.current = null;
    }, 500);
  };

  const continuePointerInteraction = (event: ReactPointerEvent<HTMLElement>) => {
    const session = pointerSession.current;
    if (!session || session.pointerId !== event.pointerId) return;

    const distance = Math.hypot(event.clientX - session.startX, event.clientY - session.startY);
    if (!session.dragging) {
      if (distance > 10) clearLongPressTimer();
      return;
    }

    event.preventDefault();
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-companion-id]');
    const targetId = Number(target?.dataset.companionId);
    if (!Number.isSafeInteger(targetId) || targetId === session.companionId) return;
    const targetIndex = companions.findIndex((companion) => companion.id === targetId);
    if (targetIndex >= 0) moveToIndex(session.companionId, targetIndex);
  };

  const finishPointerInteraction = (event: ReactPointerEvent<HTMLElement>, cancelled = false) => {
    const session = pointerSession.current;
    if (!session || session.pointerId !== event.pointerId) return;
    clearLongPressTimer();
    if (session.dragging) {
      suppressClick.current = true;
      if (!cancelled) setArranging(true);
      else setArrangementStatus(arranging ? 'Arrangement mode active.' : '');
    }
    setDraggedId(null);
    releasePointer();
  };

  const stopArranging = () => {
    clearLongPressTimer();
    releasePointer();
    suppressClick.current = false;
    setDraggedId(null);
    setArranging(false);
    setArrangementStatus('Companion order saved.');
  };

  const startArranging = () => {
    clearLongPressTimer();
    releasePointer();
    suppressClick.current = false;
    setDraggedId(null);
    setArrangementStatus('Arrangement mode started. Drag companions or use the arrow keys, then choose Done.');
    setArranging(true);
  };

  const toggleArranging = () => {
    if (arranging) stopArranging();
    else startArranging();
  };

  const handleCompanionClick = (companionId: number) => {
    if (arranging || suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    pickCompanion(companionId);
  };

  const handleArrangeKeyDown = (
    companionId: number,
    index: number,
    event: ReactKeyboardEvent<HTMLElement>,
  ) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const targetIndex = index + (event.key === 'ArrowUp' ? -1 : 1);
    if (targetIndex < 0 || targetIndex >= companions.length) return;
    moveToIndex(companionId, targetIndex);
  };

  return (
    <main className="haven-home">
      <div className="haven-home__content">
        <header className="haven-home__header">
          <div className="haven-home__brand-row">
            <span className="haven-home__brand">HAVEN</span>
          </div>

          <div className="haven-home__welcome">
            <span className="haven-home__welcome-glow" aria-hidden="true" />
            <div>
              <h1 className="haven-home__title">{greetingForHour(new Date().getHours(), displayName)}</h1>
            </div>
          </div>
        </header>

        {loading && <p className="haven-home__status" role="status">Loading your Haven…</p>}
        {error && <p className="haven-home__status haven-home__status--error" role="alert">{error}</p>}

        {!loading && !error && (
          <>
            <section className="haven-home__section" aria-labelledby="resume-heading">
              <div className="haven-home__section-heading">
                <div>
                  <p id="resume-heading" className="haven-home__eyebrow">Pick up where you left off</p>
                </div>
              </div>
              <QuickResumeCard companion={selectedCompanion} state={resumeState} onResume={resumeThread} />
            </section>

            <section className="haven-home__section" aria-labelledby="companions-heading">
              <div className="haven-home__section-heading">
                <div>
                  <p className="haven-home__eyebrow">Your space</p>
                  <h2 id="companions-heading">Companions</h2>
                </div>
                <div className="haven-home__section-actions">
                  <span className="haven-home__count">{companions.length} total</span>
                  <button
                    className="haven-home__edit"
                    type="button"
                    aria-pressed={arranging}
                    onClick={toggleArranging}
                  >
                    {arranging ? 'Done' : 'Edit'}
                  </button>
                </div>
              </div>

              {arranging && (
                <p id="companion-arrange-instructions" className="haven-home__arrange-instructions">
                  Drag a companion, or use Arrow Up and Arrow Down to change its position. Choose Done when finished.
                </p>
              )}
              <p className="haven-home__arrange-status" aria-live="polite" aria-atomic="true">{arrangementStatus}</p>

              <div className={`haven-home__companions${arranging ? ' haven-home__companions--arranging' : ''}`}>
                {companions.map((companion, index) => {
                  const contents = (
                    <>
                      <span className="haven-home__companion-portrait">
                        <Avatar name={companion.name} url={companion.avatar_url} size="lg" />
                      </span>
                      <span className="haven-home__companion-copy">
                        <strong>{companion.name}</strong>
                        {arranging && <small>Position {index + 1} of {companions.length}</small>}
                      </span>
                      {!arranging && <span className="haven-home__companion-arrow" aria-hidden="true">→</span>}
                    </>
                  );
                  const pointerProps = {
                    'data-companion-id': companion.id,
                    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => startPointerInteraction(companion.id, event),
                    onPointerMove: continuePointerInteraction,
                    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => finishPointerInteraction(event),
                    onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => finishPointerInteraction(event, true),
                    onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => finishPointerInteraction(event, true),
                  };

                  if (arranging) {
                    return (
                      <Surface
                        key={companion.id}
                        {...pointerProps}
                        role="button"
                        tabIndex={0}
                        aria-label={`${companion.name}, position ${index + 1} of ${companions.length}`}
                        aria-describedby="companion-arrange-instructions"
                        onKeyDown={(event) => handleArrangeKeyDown(companion.id, index, event)}
                        className={`haven-home__companion haven-home__companion--arranging${draggedId === companion.id ? ' haven-home__companion--dragging' : ''}`}
                      >
                        {contents}
                      </Surface>
                    );
                  }

                  return (
                    <Surface
                      as="button"
                      key={companion.id}
                      {...pointerProps}
                      interactable
                      selected={companion.id === selectedId}
                      onClick={() => handleCompanionClick(companion.id)}
                      className={`haven-home__companion${draggedId === companion.id ? ' haven-home__companion--dragging' : ''}`}
                    >
                      {contents}
                    </Surface>
                  );
                })}

                <Surface
                  as="button"
                  interactable={!arranging}
                  disabled={arranging}
                  onClick={onAddCompanion}
                  className={`haven-home__add${arranging ? ' haven-home__add--disabled' : ''}`}
                >
                  <span className="haven-home__add-icon" aria-hidden="true">+</span>
                  <span className="haven-home__companion-copy">
                    <strong>Add companion</strong>
                    <small>Create a new space</small>
                  </span>
                </Surface>
              </div>
            </section>
          </>
        )}
      </div>
      <div className="haven-scroll-end-spacer" aria-hidden="true" />
    </main>
  );
}
