import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Opens the record a search result pointed at, passed as `openRecordId` in the route state.
 * Set `ready` to false until the page has loaded what `open` needs.
 */
export const useOpenRecord = (open: (id: string) => void, ready = true) => {
  const location = useLocation();
  const navigate = useNavigate();
  const recordId = (location.state as { openRecordId?: string } | null)?.openRecordId;
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    if (!recordId || !ready) return;
    openRef.current(recordId);
    // Clear the request so reloading the page doesn't open the record again.
    navigate(location.pathname, { replace: true, state: null });
  }, [recordId, ready, navigate, location.pathname]);
};
