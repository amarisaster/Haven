import { deleteThread } from './api';

export type DeleteThreadOperation = (threadId: string) => Promise<unknown>;

/**
 * Thread deletion is intentionally content-only. Wallpaper is companion-scoped,
 * so deleting one conversation must never mutate wallpaper persistence.
 */
export async function deleteThreadPreservingCompanionWallpaper(
  threadId: string,
  operation: DeleteThreadOperation = deleteThread,
): Promise<void> {
  await operation(threadId);
}
