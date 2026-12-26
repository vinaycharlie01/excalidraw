const AUTH_STATE_COOKIE = "excplus-auth";

export const isExcalidrawPlusSignedUser =
  document.cookie.includes(AUTH_STATE_COOKIE);
