import { use, useContext } from 'react';
import { StoreContext, TitleLanguageContext } from '../context/StoreContext';
import { normalizeTitleLanguage } from '../utils/animeEntry';

export function useTitleLanguage() {
  const provided = useContext(TitleLanguageContext);
  if (provided !== null) {
    return provided;
  }
  const storeContext = use(StoreContext);
  return normalizeTitleLanguage(storeContext?.data?.settings?.titleLanguage);
}

export default useTitleLanguage;
