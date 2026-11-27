import { useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useOptionalEditGuard } from '../components/core/SettingsExitGuard';

// Mantiene la vista visible y su ruta dentro de la misma transición confirmada.
export function useDetailsRatingNavigation({ animeId, activeTab, isRatingRoute, setActiveTab, setEpisodeToRate }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const guard = useOptionalEditGuard();
  const transition = useCallback((action) => {
    if (guard) void guard.requestTransition(action);
    else action();
  }, [guard]);

  const handleRateEpisode = useCallback((episode) => {
    const apply = () => {
      setActiveTab('ratings');
      setEpisodeToRate({ episode, token: Date.now() });
      if (animeId) {
        const next = new URLSearchParams(searchParams);
        next.set('episode', episode);
        navigate(`/anime/${animeId}/ratings?${next}`, { replace: true, state: null });
      }
    };
    if (animeId) transition(apply);
    else apply();
  }, [animeId, searchParams, navigate, setActiveTab, setEpisodeToRate, transition]);

  const handleTabChange = useCallback((tabId) => {
    if (tabId === activeTab) return;
    const navigates = Boolean(animeId && (tabId === 'ratings' || isRatingRoute || activeTab === 'ratings'));
    const apply = () => {
      setActiveTab(tabId);
      if (tabId !== 'ratings') setEpisodeToRate(null);
      if (!navigates) return;
      const next = new URLSearchParams(searchParams);
      next.delete('episode'); next.delete('rate');
      const search = next.toString() ? `?${next}` : '';
      navigate(`/anime/${animeId}${tabId === 'ratings' ? '/ratings' : ''}${search}`, { replace: true, state: tabId === 'ratings' ? undefined : null });
    };
    if (navigates) transition(apply);
    else apply();
  }, [activeTab, animeId, isRatingRoute, searchParams, navigate, setActiveTab, setEpisodeToRate, transition]);

  return { handleRateEpisode, handleTabChange };
}
