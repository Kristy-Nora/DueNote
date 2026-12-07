import ReactDOM from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { initState } from "./lib/persist";
import { isTauri } from "./lib/env";
import { getCurrentWindow } from "@tauri-apps/api/window";

const splash = document.getElementById("splash");
const reveal = () =>
  isTauri() ? getCurrentWindow().show().then(() => getCurrentWindow().setFocus()).catch(() => {}) : Promise.resolve();

/** Load saved data, then render. */
const ready = initState("main").finally(() => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
  );
});

/** The opening animation plays only the first time the app starts. */
const playSplash = isTauri() ? invoke<boolean>("take_splash").catch(() => true) : Promise.resolve(true);

void playSplash.then((first): unknown => {
  if (!splash) return reveal();
  if (!first) {
    // Reopened from the note, tray or Dock: no animation, show the app as soon as it has rendered.
    splash.remove();
    return ready.then(() => requestAnimationFrame(() => void reveal()));
  }
  // The window starts hidden: show it, then play the splash once it is really on screen.
  return reveal().finally(() =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        splash.classList.add("go");
        setTimeout(() => {
          splash.classList.add("out");
          setTimeout(() => splash.remove(), 350);
        }, 1100);
      }),
    ),
  );
});
