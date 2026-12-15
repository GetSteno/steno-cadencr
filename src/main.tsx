import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { connect } from "@cadencr/tab-sdk";
import { App } from "./App";
import "./styles.css";

await connect();
const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
