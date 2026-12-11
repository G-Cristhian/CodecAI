import { useEffect, useRef, useState } from "react";

const currentRoute = () => location.hash || "#/";

export function agentPath(id: string, editing = false): string {
  // The existing store can assign "new" as an id. Escape it to keep the builder route distinct.
  const segment = id === "new" ? "%6Eew" : encodeURIComponent(id);
  return `#/agents/${segment}${editing ? "/edit" : ""}`;
}

export function parseAgentRoute(path: string): { id: string | null; editing: boolean } | null {
  if (path === "#/agents/new") return null;
  const match = /^#\/agents\/([^/]+)(\/edit)?$/.exec(path);
  if (!match) return null;
  try { return { id: decodeURIComponent(match[1]), editing: !!match[2] }; }
  catch { return { id: null, editing: !!match[2] }; }
}

export function useHashRouter() {
  const [route, setRoute] = useState(() => ({ path: currentRoute() }));
  const [pendingRoute, setPendingRoute] = useState<string | null>(null);
  const activeRoute = useRef(route);
  const dirty = useRef(false);

  useEffect(() => {
    function change() {
      const next = currentRoute();
      if (next === activeRoute.current.path) {
        setPendingRoute(null);
        return;
      }
      if (dirty.current) {
        setPendingRoute(next);
        return;
      }
      activeRoute.current = { path: next };
      dirty.current = false;
      setRoute(activeRoute.current);
    }
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);

  function leave(next: string) {
    // A completed save from a previous page must not close the current draft.
    if (route !== activeRoute.current) return;
    dirty.current = false;
    setPendingRoute(null);
    activeRoute.current = { path: next };
    setRoute(activeRoute.current);
    if (currentRoute() !== next) location.hash = next;
  }

  function stay() {
    setPendingRoute(null);
    // Restore the form as a history entry, so Back can be tried again.
    if (currentRoute() !== activeRoute.current.path) location.hash = activeRoute.current.path;
  }

  return { route: route.path, pendingRoute, dirty, leave, stay };
}
