import { createRoot } from "react-dom/client";
import App from "./App";
import "./globals.css";
import "./history.css";
import "./season/standings.css";

createRoot(document.getElementById("root")!).render(<App />);
