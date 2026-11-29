// Entry point: hydrates the prerendered page in #root.
import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { App } from "@/App";
import "@/index.css";

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
hydrateRoot(root, <StrictMode><App path={location.pathname} /></StrictMode>);
