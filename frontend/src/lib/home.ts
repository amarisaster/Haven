import type { Thread } from './types';
import { parseServerDate } from './time';

export function greetingForHour(hour: number, displayName = ''): string {
  const period = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const name = displayName.trim();
  return name ? `${period}, ${name}.` : `${period}.`;
}

function threadTimestamp(thread: Thread): number {
  const value = thread.last_message_at || thread.created_at;
  const timestamp = parseServerDate(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
}

export function selectLatestThread(threads: Thread[]): Thread | null {
  if (!threads.length) return null;
  return [...threads].sort((left, right) => threadTimestamp(right) - threadTimestamp(left))[0] || null;
}

export function isCurrentResumeRequest(
  requestedCompanionId: number,
  currentCompanionId: number,
  requestNumber: number,
  latestRequestNumber: number,
): boolean {
  return requestedCompanionId === currentCompanionId && requestNumber === latestRequestNumber;
}

export function formatThreadActivity(thread: Thread, now = new Date()): string {
  const value = thread.last_message_at || thread.created_at;
  const date = parseServerDate(value);
  if (!Number.isFinite(date.getTime())) return 'Recent conversation';

  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return `Today at ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
