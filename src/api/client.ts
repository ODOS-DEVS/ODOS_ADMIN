const RAW_API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.trim() ?? "";

function normalizeApiBaseUrl(value: string) {
  if (!value) {
    return "";
  }

  const normalized = value.replace(/\/$/, "");

  // A PATH like "/api" resolves against the origin this page was served from; only an
  // absolute URL names its own host.
  //
  // This matters more than it looks. `.env.development` used to hardcode
  // http://localhost:5173/api, which is correct only while Vite actually holds 5173. Vite
  // falls back to 5174 whenever 5173 is taken — another dev server, a forgotten tab — and the
  // app then sent every request, including the login credentials, to whatever was on 5173.
  // Observed exactly that: the page was served from :5174 while `host: localhost:5173` went to
  // a server proxying STAGING, and the login failed with "Invalid email or password" because
  // the local account does not exist there. A port collision silently became a
  // cross-environment leak.
  //
  // Resolving against `location.origin` removes the assumption: the API is wherever this page
  // came from, whichever port that turned out to be.
  const relativeBase =
    normalized.startsWith("/") && typeof window !== "undefined"
      ? window.location.origin
      : undefined;

  try {
    return new URL(normalized, relativeBase).toString().replace(/\/$/, "");
  } catch {
    return "";
  }
}

const API_BASE_URL = normalizeApiBaseUrl(RAW_API_BASE_URL);
const BACKEND_WARMUP_WINDOW_MS = 120_000;
const BACKEND_WARMUP_TIMEOUT_MS = 60_000;
const BACKEND_WARMUP_RETRY_DELAYS_MS = [2_000, 5_000, 10_000, 15_000, 25_000, 35_000];
const REQUEST_RETRY_DELAYS_MS = [0, 4_000, 10_000];
const REQUEST_TIMEOUT_MS = 45_000;

let backendWarmupPromise: Promise<void> | null = null;
let lastBackendReadyAt = 0;

function isRemoteApiUrl(value: string) {
  if (!value) {
    return false;
  }

  try {
    const { hostname } = new URL(value);
    return hostname !== "localhost" && hostname !== "127.0.0.1";
  } catch {
    return false;
  }
}

const SHOULD_WARM_REMOTE_BACKEND = isRemoteApiUrl(API_BASE_URL);

type RequestOptions = RequestInit & {
  token?: string | null;
};

export class ApiError extends Error {
  status?: number;
  /** Machine-readable business error code, when the API sends one (e.g. ORDER_NOT_DISPATCHED). */
  code?: string;
  /**
   * Field-level problems from a 422, as FastAPI reports them
   * (`[{loc: ["body", "title"], msg}]`). Lets a form put the message beside
   * the field instead of in a toast.
   */
  fieldErrors?: Array<{ loc: Array<string | number>; msg: string }>;

  constructor(
    message: string,
    status?: number,
    code?: string,
    fieldErrors?: Array<{ loc: Array<string | number>; msg: string }>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/** Register a callback for expired/invalid admin sessions (401). */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler;
}

function delay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function isNetworkFailure(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }

  const message = error.message.toLowerCase();
  return (
    /failed to fetch|networkerror|load failed|abort|timed out|timeout|network request failed/i.test(
      message,
    ) || error.name === "AbortError"
  );
}

function shouldRetryRequest(error: unknown) {
  if (isNetworkFailure(error)) {
    return true;
  }
  if (error instanceof ApiError && error.status && error.status >= 502) {
    return true;
  }
  return false;
}

async function pingBackendHealth() {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), BACKEND_WARMUP_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/health`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-store",
      },
      cache: "no-store",
      mode: "cors",
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new ApiError(`Backend health check failed with status ${response.status}`, response.status);
    }

    lastBackendReadyAt = Date.now();
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function warmBackendIfNeeded() {
  if (!SHOULD_WARM_REMOTE_BACKEND) {
    return;
  }

  if (Date.now() - lastBackendReadyAt < BACKEND_WARMUP_WINDOW_MS) {
    return;
  }

  if (backendWarmupPromise) {
    return backendWarmupPromise;
  }

  backendWarmupPromise = (async () => {
    let lastError: unknown;

    for (let attempt = 0; attempt <= BACKEND_WARMUP_RETRY_DELAYS_MS.length; attempt += 1) {
      try {
        await pingBackendHealth();
        return;
      } catch (error) {
        lastError = error;
        const retryDelay = BACKEND_WARMUP_RETRY_DELAYS_MS[attempt];
        if (retryDelay) {
          await delay(retryDelay);
        }
      }
    }

    throw lastError;
  })().finally(() => {
    backendWarmupPromise = null;
  });

  return backendWarmupPromise;
}

function buildNetworkError() {
  return new ApiError(
    `We couldn't reach the ODOS backend at ${API_BASE_URL}. Check that the API is running and reachable, then tap Try again.`,
  );
}

export async function requestJson<T>(path: string, options: RequestOptions = {}) {
  if (!RAW_API_BASE_URL) {
    throw new ApiError("Missing VITE_API_BASE_URL");
  }

  if (!API_BASE_URL) {
    throw new ApiError(
      "Invalid VITE_API_BASE_URL. Use a full URL like https://appbe.odos.market/api",
    );
  }

  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");

  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }

  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let lastError: unknown;

  // Only reads are repeated. A lost answer doesn't mean the change wasn't saved, and
  // sending it again could refund, pay or create something twice.
  const retryDelays = (options.method ?? "GET").toUpperCase() === "GET" ? REQUEST_RETRY_DELAYS_MS : [0];

  for (let attempt = 0; attempt < retryDelays.length; attempt += 1) {
    const retryDelay = retryDelays[attempt];
    if (retryDelay > 0) {
      lastBackendReadyAt = 0;
      await delay(retryDelay);
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const upstreamSignal = options.signal;
    const abortFromUpstream = () => controller.abort();
    upstreamSignal?.addEventListener("abort", abortFromUpstream);

    try {
      await warmBackendIfNeeded();
      const response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers,
        mode: "cors",
        cache: "no-store",
        signal: controller.signal,
      });
      lastBackendReadyAt = Date.now();

      if (!response.ok) {
        let message = `Request failed with status ${response.status}`;
        let code: string | undefined;
        let fieldErrors: Array<{ loc: Array<string | number>; msg: string }> | undefined;
        try {
          const payload = (await response.json()) as { detail?: unknown; code?: unknown; errors?: unknown };
          // This API flattens `detail` to a sentence and, for validation
          // failures, carries the located errors alongside in `errors`.
          const located = Array.isArray(payload.errors) ? payload.errors : Array.isArray(payload.detail) ? payload.detail : null;
          if (located) {
            fieldErrors = located
              .filter((entry): entry is { loc: Array<string | number>; msg: string } =>
                Boolean(entry) && typeof entry === "object" && typeof (entry as { msg?: unknown }).msg === "string",
              )
              .map((entry) => ({ loc: Array.isArray(entry.loc) ? entry.loc : [], msg: entry.msg }));
          }
          if (typeof payload.detail === "string" && payload.detail.trim()) {
            message = payload.detail;
          } else if (Array.isArray(payload.detail)) {
            // FastAPI validation errors: keep them for the form, and say the
            // first one in words rather than "status 422".
            fieldErrors = payload.detail
              .filter((entry): entry is { loc: Array<string | number>; msg: string } =>
                Boolean(entry) && typeof entry === "object" && typeof (entry as { msg?: unknown }).msg === "string",
              )
              .map((entry) => ({ loc: Array.isArray(entry.loc) ? entry.loc : [], msg: entry.msg }));
            const first = fieldErrors[0];
            if (first) {
              const field = first.loc.filter((part) => part !== "body").join(".");
              message = field ? `${field}: ${first.msg}` : first.msg;
            }
          }
          if (typeof payload.code === "string") code = payload.code;
        } catch {
          // ignore non-json error payloads
        }
        const apiError = new ApiError(message, response.status, code, fieldErrors);
        if (response.status === 401) {
          unauthorizedHandler?.();
        }
        if (shouldRetryRequest(apiError) && attempt < retryDelays.length - 1) {
          lastError = apiError;
          continue;
        }
        throw apiError;
      }

      // 204 No Content (view/bookmark-style endpoints) has no body to parse.
      if (response.status === 204) {
        return undefined as T;
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError" && !upstreamSignal?.aborted) {
        throw new ApiError(
          `The request to ${path} timed out after ${Math.round(REQUEST_TIMEOUT_MS / 1000)} seconds. Try again in a moment.`,
        );
      }
      if (error instanceof Error && /expected pattern|invalid url/i.test(error.message)) {
        throw new ApiError(
          "The admin API URL is invalid. Set VITE_API_BASE_URL to a full URL like https://appbe.odos.market/api",
        );
      }

      const browserOrigin =
        typeof window !== "undefined" && window.location?.origin ? window.location.origin : "unknown";
      const pointsAtLocalApi =
        API_BASE_URL.includes("localhost") || API_BASE_URL.includes("127.0.0.1");
      const runningOnRemoteHost =
        browserOrigin !== "unknown" &&
        !browserOrigin.includes("localhost") &&
        !browserOrigin.includes("127.0.0.1");

      if (pointsAtLocalApi && runningOnRemoteHost) {
        throw new ApiError(
          `This admin site is configured with a local API URL (${API_BASE_URL}). Rebuild with VITE_API_BASE_URL=https://appbe.odos.market/api`,
        );
      }

      if (shouldRetryRequest(error) && attempt < retryDelays.length - 1) {
        lastError = error;
        continue;
      }

      if (isNetworkFailure(error)) {
        throw buildNetworkError();
      }

      throw error;
    } finally {
      window.clearTimeout(timeoutId);
      upstreamSignal?.removeEventListener("abort", abortFromUpstream);
    }
  }

  if (isNetworkFailure(lastError)) {
    throw buildNetworkError();
  }

  throw lastError;
}

export { API_BASE_URL };
