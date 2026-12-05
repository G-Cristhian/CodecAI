import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { S } from "../../src/strings";
import "./index.css";

document.title = S.app.name;
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
