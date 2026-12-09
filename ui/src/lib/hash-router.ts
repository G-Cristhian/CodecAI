import { useEffect, useRef, useState } from "react";

const currentRoute = () => location.hash || "#/";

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
      if (activeRoute.current.path === "#/agents/new" && dirty.current) {
        setPendingRoute(next);
        return;
      }
      activeRoute.current = { path: next };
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
    // Restore the builder as a history entry, so Back can be tried again.
    if (currentRoute() !== activeRoute.current.path) location.hash = activeRoute.current.path;
  }

  return { route: route.path, pendingRoute, dirty, leave, stay };
}
