import { createRoot } from "react-dom/client";
import "../index.css";
import "../theme/fonts.css";
import "../theme/theme02.css";
import { Login } from "./login";

createRoot(document.getElementById("root")!).render(<Login />);
