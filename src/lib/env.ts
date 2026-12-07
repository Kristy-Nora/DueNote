/** Tiny, dependency-free helpers. Kept separate so the desktop note never pulls in app data. */
export const isTauri = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
