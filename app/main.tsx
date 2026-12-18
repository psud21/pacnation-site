import { createRoot } from "react-dom/client";
import App from "./App";
import "./globals.css";
import "./history.css";
import "./season/standings.css";
import "./managers/efficiency.css";
import "./trades.css";
import "./prizes.css";

createRoot(document.getElementById("root")!).render(<App />);
