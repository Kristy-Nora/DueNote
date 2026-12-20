import ReactDOM from "react-dom/client";
import { Widget } from "./Widget";
import { Appearance } from "./Appearance";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "../lib/env";
import { initState, reloadState } from "../lib/persist";
import "./widget.css";

const panel = isTauri() ? getCurrentWindow().label === "appearance" : new URLSearchParams(location.search).has("appearance");
if (panel) document.title = "便签外观";
(panel ? reloadState("widget") : initState("widget")).finally(() => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    panel ? <Appearance /> : <Widget />,
  );
});
