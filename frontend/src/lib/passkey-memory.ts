/**
 * This browser has used a passkey: the login page then offers it first
 * (decision 128). A cookie, so the server renders the right screen at once. It
 * says nothing about who used it.
 */
export const PASSKEY_COOKIE = "passkeyHere";

const YEAR_SECONDS = 365 * 24 * 60 * 60;

export function rememberPasskey() {
  document.cookie = `${PASSKEY_COOKIE}=1; Path=/; Max-Age=${YEAR_SECONDS}; SameSite=Lax`;
}

export function forgetPasskey() {
  document.cookie = `${PASSKEY_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}
