import { IconContext } from "react-icons";
import { createRoot } from "react-dom/client";

import "./favicon.ico";
import "./styles/index.scss";
import "./i18n";
import App from "./components/App";
import ErrorBoundary from "./components/ErrorBoundary";

const root = createRoot(document.querySelector("#app"));
root.render(
  <IconContext.Provider value={{className: "react-icons"}}>
    <ErrorBoundary>
      <App/>
    </ErrorBoundary>
  </IconContext.Provider>
);

// Hide the loader.
document.querySelector(".loading").style.display = "none";
