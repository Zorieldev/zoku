import { useSyncExternalStore } from 'react';
import { addHistory, getHistorySnapshot, removeHistory, subscribeHistory } from '../utils/searchHistory';

export function useSearchHistory() {
  const snapshot = useSyncExternalStore(subscribeHistory, getHistorySnapshot, getHistorySnapshot);
  return { ...snapshot, addHistory, removeHistory };
}
