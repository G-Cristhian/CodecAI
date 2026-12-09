import type { CodecaiBridge } from "../../src/agents/bridge.js";

declare global {
  interface Window { codecai: CodecaiBridge }
}
