import { useEffect, useRef, useState } from "react";

const currentRoute = () => location.hash || "#/";

export function useHashRouter() {
  const [route, setRoute] = useState(currentRoute);
  const [pendingRoute, setPendingRoute] = useState<string | null>(null);
  const activeRoute = useRef(route);
  const dirty = useRef(false);

  useEffect(() => {
    function change() {
      const next = currentRoute();
      if (next === activeRoute.current) {
        setPendingRoute(null);
        return;
      }
      if (activeRoute.current === "#/agents/new" && dirty.current) {
        setPendingRoute(next);
        return;
      }
      activeRoute.current = next;
      setRoute(next);
    }
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);

  function leave(next: string) {
    dirty.current = false;
    setPendingRoute(null);
    activeRoute.current = next;
    setRoute(next);
    if (currentRoute() !== next) location.hash = next;
  }

  function stay() {
    setPendingRoute(null);
    // Restore the builder as a history entry, so Back can be tried again.
    if (currentRoute() !== activeRoute.current) location.hash = activeRoute.current;
  }

  return { route, pendingRoute, dirty, leave, stay };
}
