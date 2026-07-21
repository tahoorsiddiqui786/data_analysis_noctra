import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./styles/App.css";
import "./styles/index.css";
import App from "./App";

// Initialise theme before first paint (default: dark)
document.documentElement.dataset.theme = localStorage.getItem("noctra-theme") || "dark";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
