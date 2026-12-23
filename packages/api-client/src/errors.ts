/** Server error envelope: {code, message, correlationId, fields}. */
export interface ErrorEnvelope {
  code: string;
  message: string;
  correlationId?: string;
  fields?: Record<string, string>;
}

/**
 * A failed API call. `status` 0 means the request never got an HTTP answer (offline, DNS, timeout):
 * for a scan that is an UNKNOWN outcome, never a grant.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly correlationId?: string;
  readonly fields?: Record<string, string>;

  constructor(status: number, envelope: Partial<ErrorEnvelope>) {
    super(envelope.message ?? defaultMessage(status));
    this.name = "ApiError";
    this.status = status;
    this.code = envelope.code ?? (status === 0 ? "NETWORK_ERROR" : `HTTP_${status}`);
    this.correlationId = envelope.correlationId;
    this.fields = envelope.fields;
  }

  /** No authoritative answer: network failure, timeout, 502-504. The caller must not assume success. */
  get isUnknownOutcome(): boolean {
    return this.status === 0 || this.status === 502 || this.status === 503 || this.status === 504;
  }
}

function defaultMessage(status: number): string {
  if (status === 0) return "Can't reach the server. Check your connection.";
  if (status === 401) return "Your session has ended. Sign in again.";
  if (status === 403) return "You don't have access to this.";
  if (status === 404) return "Not found.";
  if (status === 409) return "This changed somewhere else. Reload and try again.";
  if (status === 429) return "Too many attempts. Wait a few minutes and try again.";
  if (status >= 500) return "The service is temporarily unavailable. Try again shortly.";
  return "Something went wrong.";
}

export async function toApiError(response: Response | undefined, cause?: unknown): Promise<ApiError> {
  if (!response) {
    const e = new ApiError(0, {});
    (e as { cause?: unknown }).cause = cause;
    return e;
  }
  let envelope: Partial<ErrorEnvelope> = {};
  try {
    const text = await response.clone().text();
    if (text) envelope = JSON.parse(text) as Partial<ErrorEnvelope>;
  } catch {
    // Non-JSON error body (proxy page): keep the generic message.
  }
  return new ApiError(response.status, envelope);
}
