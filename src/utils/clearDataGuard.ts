export interface ClearDataConfirmRequest {
  title: string;
  description: string;
  recordCount?: number;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}

type ClearHandler = (request: ClearDataConfirmRequest) => void;

let registeredHandler: ClearHandler | null = null;

export function registerPasswordClearHandler(handler: ClearHandler | null): () => void {
  registeredHandler = handler;
  return () => {
    if (registeredHandler === handler) {
      registeredHandler = null;
    }
  };
}

/**
 * Triggers the single unified password confirmation modal before executing any clear-data action.
 * Fails closed if no confirmation modal handler is currently mounted.
 */
export function requestPasswordProtectedClear(request: ClearDataConfirmRequest): void {
  if (!registeredHandler) {
    console.warn('[ClearDataGuard] Blocked clear-data request because confirmation modal handler is not registered.');
    return;
  }
  registeredHandler(request);
}
