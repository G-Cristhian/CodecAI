import type { LoomBridge } from "../../src/agents/bridge.js";

declare global {
  interface Window { loom: LoomBridge }
}
