import { contextBridge, ipcRenderer } from "electron";
import type { CodecaiBridge } from "./agents/bridge.js";

// Sandboxed preloads can require Electron only. All other imports must be types.
const bridge: CodecaiBridge = {
  agents: {
    list: () => ipcRenderer.invoke("agents:list"),
    save: (agent, apiKey) => ipcRenderer.invoke("agents:save", agent, apiKey),
    delete: (id) => ipcRenderer.invoke("agents:delete", id),
  },
};
contextBridge.exposeInMainWorld("codecai", bridge);
