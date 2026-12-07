import ReactDOM from "react-dom/client";
import { Widget } from "./Widget";
import { initState } from "../lib/persist";
import "./widget.css";

initState("widget").finally(() => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <Widget />,
  );
});
