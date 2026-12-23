/**
 * App-wide settings. Nothing here grants access or holds a secret: the server decides every scan.
 */

/**
 * Origin of the API, such as "https://access.example.edu". Empty means the same origin as the
 * page, which is how the web build is served (Nginx sends /api to the API). Phones need a full
 * URL: set EXPO_PUBLIC_API_URL at build time.
 */
export const API_URL: string = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

/** Ask for a new QR code this long before the current one expires (server time). */
export const QR_REFRESH_LEAD_MS = 10_000;

/** How long a granted result stays up when "Return to scanner automatically" is on. */
export const AUTO_RETURN_MS = 2500;

/** A code that was just handled is ignored until it has been out of view for this long. */
export const SAME_CODE_GAP_MS = 1500;

/** How often service and session status is refetched while a screen shows it. */
export const STATUS_REFRESH_MS = 60_000;
