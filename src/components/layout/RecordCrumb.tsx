import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type RecordCrumbValue = {
  label: string | null;
  setLabel: (label: string | null) => void;
};

const RecordCrumbContext = createContext<RecordCrumbValue | null>(null);

/**
 * Lets a record page tell the breadcrumb what it is looking at.
 *
 * The last crumb falls back to the final URL segment, which on a detail page
 * is a UUID — "Orders / 8d8f3e73-a72d-4dd0-b6c9-e294950e4507" tells the
 * reader nothing and takes a whole line doing it. The page knows the human
 * name once it has loaded the record, so it hands it over here.
 */
export function RecordCrumbProvider({ children }: { children: ReactNode }) {
  const [label, setLabel] = useState<string | null>(null);
  const value = useMemo(() => ({ label, setLabel }), [label]);
  return <RecordCrumbContext.Provider value={value}>{children}</RecordCrumbContext.Provider>;
}

export function useRecordCrumbLabel() {
  return useContext(RecordCrumbContext)?.label ?? null;
}

/**
 * Publish this page's record name to the breadcrumb.
 *
 * Clears on unmount so navigating from one order to a list does not leave the
 * previous order's number stranded in the bar.
 */
export function useRecordCrumb(label: string | null | undefined) {
  const context = useContext(RecordCrumbContext);
  const setLabel = context?.setLabel;
  const clear = useCallback(() => setLabel?.(null), [setLabel]);

  useEffect(() => {
    setLabel?.(label ?? null);
    return clear;
  }, [label, setLabel, clear]);
}
