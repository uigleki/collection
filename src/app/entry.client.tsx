import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { HydratedRouter } from "react-router/dom";
import { supportInterestInvokers } from "@/lib/interest.ts";
import { trackBrowserTransitions } from "./PageTransition.tsx";

trackBrowserTransitions();
supportInterestInvokers();

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
  );
});
