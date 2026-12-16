/** Remembers that the viewer hid the menu panel on a desktop. */
export const SIDEBAR_COOKIE = "app.sidebar";
export const SIDEBAR_HIDDEN = "hidden";

export function rememberSidebarHidden(hidden: boolean) {
  document.cookie = hidden
    ? `${SIDEBAR_COOKIE}=${SIDEBAR_HIDDEN}; path=/; max-age=31536000; samesite=lax`
    : `${SIDEBAR_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
