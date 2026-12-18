import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Play, Square } from 'lucide-react';
import { employeeApi } from '../services/employeeApi';
import type { WorkSessionState } from '../types/employee';

interface WorkTimerWidgetProps {
  initialSession?: WorkSessionState | null;
  onSessionUpdated?: (session: WorkSessionState, message?: string) => void;
  compact?: boolean;
}

const DEFAULT_SHIFT_SECONDS = 8 * 3600;

function formatHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

function formatHoursMinutes(totalSeconds: number): string {
  const safeMins = Math.floor(Math.max(0, totalSeconds) / 60);
  const hrs = Math.floor(safeMins / 60);
  const mins = safeMins % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
}

function formatLocalTime(isoString: string | null): string {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function computeLiveMetrics(session: WorkSessionState | null, nowMs: number) {
  const shiftTarget = session?.shiftTargetSeconds ?? DEFAULT_SHIFT_SECONDS;
  if (!session) {
    return { sessionSeconds: 0, totalWorkedSeconds: 0, remainingSeconds: shiftTarget, overtimeSeconds: 0 };
  }

  const priorSeconds = Math.max(0, session.priorSeconds ?? 0);
  if (session.active && session.startedAt) {
    const startMs = Date.parse(session.startedAt);
    if (Number.isFinite(startMs)) {
      const gross = Math.max(0, Math.floor((nowMs - startMs) / 1000));
      const segmentSecs =
        priorSeconds > 0 ? gross : Math.max(0, gross - (session.breakMinutes ?? 0) * 60);
      const totalWorkedSeconds = priorSeconds + segmentSecs;
      const remainingSeconds = Math.max(0, shiftTarget - totalWorkedSeconds);
      const overtimeSeconds = Math.max(0, totalWorkedSeconds - shiftTarget);
      return { sessionSeconds: segmentSecs, totalWorkedSeconds, remainingSeconds, overtimeSeconds };
    }
  }

  const totalWorkedSeconds = Math.max(
    0,
    session.workedSeconds ?? (session.totalWorkMinutes ?? 0) * 60,
  );
  const sessionSeconds = Math.max(0, session.sessionSeconds ?? totalWorkedSeconds);
  const remainingSeconds = Math.max(0, shiftTarget - totalWorkedSeconds);
  const overtimeSeconds = Math.max(0, totalWorkedSeconds - shiftTarget);
  return { sessionSeconds, totalWorkedSeconds, remainingSeconds, overtimeSeconds };
}

/**
 * One-click Employee Working Hours Timer synced strictly to authoritative server timestamps.
 */
export const WorkTimerWidget: React.FC<WorkTimerWidgetProps> = ({
  initialSession = null,
  onSessionUpdated,
  compact = false,
}) => {
  const [session, setSession] = useState<WorkSessionState | null>(initialSession);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [busy, setBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialSession !== undefined && initialSession !== null) {
      setSession(initialSession);
    }
  }, [initialSession]);

  useEffect(() => {
    let active = true;
    if (initialSession === null) {
      employeeApi
        .getWorkSession()
        .then((res) => {
          if (active) setSession(res.workSession);
        })
        .catch(() => {
          /* Ignore initial background fetch errors when mocked */
        });
    }
    return () => {
      active = false;
    };
  }, [initialSession]);

  useEffect(() => {
    if (!session?.active) return undefined;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [session?.active, session?.startedAt]);

  const { sessionSeconds, totalWorkedSeconds, remainingSeconds, overtimeSeconds } =
    computeLiveMetrics(session, nowMs);
  const status = session?.status ?? 'IDLE';

  const handleStartLoginTime = async () => {
    if (busy || status === 'ACTIVE') return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await employeeApi.startWork();
      setSession(res.workSession);
      setNowMs(Date.now());
      setStatusMsg(res.message);
      onSessionUpdated?.(res.workSession, res.message);
    } catch (err) {
      setErrorMsg((err as Error).message);
      try {
        const synced = await employeeApi.getWorkSession();
        setSession(synced.workSession);
      } catch {
        /* no-op */
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEndWork = async () => {
    if (busy || status !== 'ACTIVE') return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await employeeApi.endWork();
      setSession(res.workSession);
      setNowMs(Date.now());
      setStatusMsg(res.message);
      onSessionUpdated?.(res.workSession, res.message);
    } catch (err) {
      setErrorMsg((err as Error).message);
      try {
        const synced = await employeeApi.getWorkSession();
        setSession(synced.workSession);
      } catch {
        /* no-op */
      }
    } finally {
      setBusy(false);
    }
  };

  const statusBadgeLabel =
    status === 'ACTIVE'
      ? 'WORK IN PROGRESS'
      : status === 'COMPLETED'
        ? 'SHIFT COMPLETED'
        : 'READY TO START';

  const workStatusText =
    status === 'ACTIVE' ? 'Active' : status === 'COMPLETED' ? 'Completed' : 'Not Started';

  const displayClockSeconds =
    status === 'ACTIVE' ? sessionSeconds : totalWorkedSeconds;

  const countdownText =
    overtimeSeconds > 0
      ? `+${formatHms(overtimeSeconds)} OT`
      : formatHms(remainingSeconds);

  return (
    <section
      className={`bgg-emp-work-timer ${compact ? 'is-compact' : ''} ${status === 'ACTIVE' ? 'is-running' : ''}`}
      aria-label="Working Hours Timer"
    >
      <div className="bgg-emp-timer-head">
        <div>
          <span className="bgg-emp-timer-eyebrow">EMPLOYEE TIME TRACKING</span>
          <h3 className="bgg-emp-timer-title">
            <Clock size={17} aria-hidden="true" />
            <span>Working Hours</span>
          </h3>
        </div>
        <span
          className={`bgg-emp-timer-pill ${
            status === 'ACTIVE' ? 'is-active' : status === 'COMPLETED' ? 'is-done' : ''
          }`}
        >
          {status === 'ACTIVE' && <span className="bgg-emp-timer-dot" aria-hidden="true" />}
          {statusBadgeLabel}
        </span>
      </div>

      <div className="bgg-emp-timer-body">
        <div className="bgg-emp-timer-clock-wrap">
          <div className="bgg-emp-timer-clock" aria-live="off">
            {formatHms(displayClockSeconds)}
          </div>
          <div className="bgg-emp-timer-meta-note">
            {status === 'ACTIVE'
              ? `Live session timer • 8h Shift Countdown: ${countdownText}`
              : status === 'COMPLETED'
                ? `Session saved (${formatLocalTime(session?.startedAt ?? null)} – ${formatLocalTime(session?.endedAt ?? null)}) • Click Start Login Time to continue`
                : 'Click Start Login Time to begin your shift countdown'}
          </div>
        </div>

        <div className="bgg-emp-timer-actions">
          {(status === 'IDLE' || status === 'COMPLETED') && (
            <button
              type="button"
              className="bgg-emp-timer-btn is-start"
              disabled={busy}
              onClick={handleStartLoginTime}
            >
              <Play size={16} aria-hidden="true" />
              <span>{busy ? 'Starting...' : 'Start Login Time'}</span>
            </button>
          )}

          {status === 'ACTIVE' && (
            <button
              type="button"
              className="bgg-emp-timer-btn is-end"
              disabled={busy}
              onClick={handleEndWork}
            >
              <Square size={15} aria-hidden="true" />
              <span>{busy ? 'Ending...' : 'End Work'}</span>
            </button>
          )}

          {status === 'COMPLETED' && (
            <div className="bgg-emp-timer-done-chip">
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>Today&apos;s Work Logged</span>
            </div>
          )}
        </div>
      </div>

      <div className="bgg-emp-timer-stats">
        <div className="bgg-emp-timer-stat">
          <span className="bgg-emp-timer-stat-label">Work Start</span>
          <strong className="bgg-emp-timer-stat-val">
            {formatLocalTime(session?.startedAt ?? null)}
          </strong>
        </div>
        <div className="bgg-emp-timer-stat">
          <span className="bgg-emp-timer-stat-label">Work Status</span>
          <strong className={`bgg-emp-timer-stat-val ${status === 'ACTIVE' ? 'is-accent' : ''}`}>
            {workStatusText}
          </strong>
        </div>
        <div className="bgg-emp-timer-stat">
          <span className="bgg-emp-timer-stat-label">Today&apos;s Total</span>
          <strong className="bgg-emp-timer-stat-val">{formatHoursMinutes(totalWorkedSeconds)}</strong>
        </div>
        <div className="bgg-emp-timer-stat">
          <span className="bgg-emp-timer-stat-label">Shift Countdown</span>
          <strong className={`bgg-emp-timer-stat-val ${status === 'ACTIVE' ? 'is-accent' : ''}`}>
            {countdownText}
          </strong>
        </div>
      </div>

      {errorMsg && (
        <div className="bgg-emp-timer-feedback is-error" role="alert">
          {errorMsg}
        </div>
      )}
      {statusMsg && !errorMsg && (
        <div className="bgg-emp-timer-feedback is-ok" role="status">
          {statusMsg}
        </div>
      )}
    </section>
  );
};
