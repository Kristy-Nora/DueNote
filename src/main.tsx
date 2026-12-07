import ReactDOM from "react-dom/client";
import App from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { initState } from "./lib/persist";
import { isTauri } from "./lib/env";
import { getCurrentWindow } from "@tauri-apps/api/window";

// Load saved data first (the splash screen covers this), then show the app.
initState("main").finally(() => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
  );
});

// The window starts hidden: show it, then play the splash once it is really on screen, so a
// cold start (double-click) gets the same opening animation as reopening from the tray.
const splash = document.getElementById("splash");
const start = () => {
  if (!splash) return;
  splash.classList.add("go");
  setTimeout(() => {
    splash.classList.add("out");
    setTimeout(() => splash.remove(), 350);
  }, 1100);
};
const reveal = isTauri()
  ? getCurrentWindow().show().then(() => getCurrentWindow().setFocus()).catch(() => {})
  : Promise.resolve();
reveal.finally(() => requestAnimationFrame(() => requestAnimationFrame(start)));
