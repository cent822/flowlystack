import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import "./theme/fonts.css";
import "./theme/theme02.css";

// No automatic retries or refetching when the window gets the focus: the live stream (lib/live.ts) says what changed.
// "always": FlowlyStack runs on this computer, so it goes on working while the browser reports that there is no internet.
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, networkMode: "always" }, mutations: { networkMode: "always" } } });

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <App />
  </QueryClientProvider>,
);
