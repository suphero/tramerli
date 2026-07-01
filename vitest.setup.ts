import "@testing-library/jest-dom";
import { vi } from "vitest";

// The real `server-only` package throws unconditionally unless resolved under
// Next's "react-server" webpack/turbopack condition (which is how it guards
// client bundles at build time — see lib/d1.ts, lib/db.ts, lib/catalog.ts,
// lib/catalog-service.ts). Vitest has no such condition, so tests that import
// these server-only modules directly (lib/db.test.ts, lib/catalog.test.ts,
// lib/catalog-service.test.ts) would otherwise fail at import time. Neutralize
// it globally for tests; the real guard still applies to `next build`.
vi.mock("server-only", () => ({}));
