import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { connect } from "@cadencr/tab-sdk";
import { App } from "./App";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");

try {
  const client = await connect();
  createRoot(root).render(
    <StrictMode>
      <App client={client} />
    </StrictMode>,
  );
} catch (e) {
  // No SDK, so no host to ask: show the reason as plain text.
  const p = document.createElement("p");
  p.textContent = e instanceof Error ? e.message : String(e);
  root.replaceChildren(p);
}
