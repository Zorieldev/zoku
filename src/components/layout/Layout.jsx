import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sidebar } from './Sidebar';
import { TitleBar } from './TitleBar';
import PlaybackStatusBar from './PlaybackStatusBar';
import { useScrollManager } from '../../hooks/useScrollManager';
import BackButton from '../ui/BackButton';
import LoadingSpinner from '../ui/LoadingSpinner';
import ScrollToTopButton from '../ui/ScrollToTopButton';
import { ToastContainer } from '../ui/ToastContainer';
import { previewNavigationHistory, syncNavigationHistory } from '../../utils/navigationHistory';
import { usePlayback } from '../../hooks/usePlayback';
import { useStore } from '../../hooks/useStore';
import { AnimeDetailsBackdropHostContext } from '../anime/details/AnimeDetailsBackdropHostContext';
import styles from './Layout.module.css';

const Layout = () => {
  const { t } = useTranslation();
  const contentRef = useRef(null);
  const layoutRef = useRef(null);
  const playbackSlotRef = useRef(null);
  const fallbackMeasureRef = useRef(null);
  const [backdropHost, setBackdropHost] = useState(null);
  const location = useLocation();
  const navigationType = useNavigationType();
  const navState = previewNavigationHistory(location, navigationType);
  const { playingEp } = usePlayback();
  const { data } = useStore();
  const isPlaybackDockVisible = Boolean(playingEp && !data?.settings?.playbackStatusBarHidden);
  const [lastEpisode, setLastEpisode] = useState(playingEp);
  const [phase, setPhase] = useState('hidden');
  const [expanded, setExpanded] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const visibleRef = useRef(isPlaybackDockVisible);
  const finishTimerRef = useRef(null);
  visibleRef.current = isPlaybackDockVisible;

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return undefined;
    const onChange = (event) => setReducedMotion(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useLayoutEffect(() => {
    if (isPlaybackDockVisible) setLastEpisode(playingEp);
  }, [isPlaybackDockVisible, playingEp]);

  useLayoutEffect(() => {
    let frame = null;
    let nextFrame = null;
    const finish = () => setPhase(visibleRef.current ? 'settled' : 'hidden');
    const scheduleFinish = () => { finishTimerRef.current = window.setTimeout(finish, 300); };
    if (reducedMotion) {
      setExpanded(isPlaybackDockVisible);
      finish();
    } else if (isPlaybackDockVisible) {
      setPhase('entering');
      if (phase === 'hidden') {
        setExpanded(false);
        frame = requestAnimationFrame(() => {
          nextFrame = requestAnimationFrame(() => {
            setExpanded(true);
            scheduleFinish();
          });
        });
      } else {
        setExpanded(true);
        scheduleFinish();
      }
    } else if (phase !== 'hidden') {
      setPhase('exiting');
      setExpanded(false);
      scheduleFinish();
    }
    return () => {
      if (frame != null) cancelAnimationFrame(frame);
      if (nextFrame != null) cancelAnimationFrame(nextFrame);
      window.clearTimeout(finishTimerRef.current);
    };
    // La fase se muestrea solo cuando cambia la visibilidad o la preferencia de movimiento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaybackDockVisible, reducedMotion]);

  const handleSlotTransitionEnd = (event) => {
    if (event.target !== event.currentTarget || event.propertyName !== 'grid-template-rows') return;
    window.clearTimeout(finishTimerRef.current);
    setPhase(visibleRef.current ? 'settled' : 'hidden');
  };

  useLayoutEffect(() => {
    const root = layoutRef.current;
    const slot = playbackSlotRef.current;
    const content = contentRef.current;
    if (!root || !slot || !content) return undefined;

    let active = true;
    const measure = () => {
      if (!active) return;
      const occupiedHeight = slot.getBoundingClientRect().height;
      const contentHeight = content.clientHeight;
      root.style.setProperty('--playback-occupied-height', `${occupiedHeight}px`);
      root.style.setProperty('--playback-content-height', `${contentHeight}px`);
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (observer) {
      observer.observe(slot);
      observer.observe(content);
    } else {
      fallbackMeasureRef.current = measure;
      window.addEventListener('resize', measure);
    }
    return () => {
      active = false;
      fallbackMeasureRef.current = null;
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', measure);
      root.style.removeProperty('--playback-occupied-height');
      root.style.removeProperty('--playback-content-height');
    };
  }, []);

  useLayoutEffect(() => {
    fallbackMeasureRef.current?.();
  }, [phase, expanded, isPlaybackDockVisible]);

  useEffect(() => {
    syncNavigationHistory(location, navigationType);
  }, [location, navigationType]);

  useScrollManager(contentRef);

  return (
    <div ref={layoutRef} className={styles.layout}>
      <TitleBar />
      <div className={styles.ambient}></div>
      <Sidebar activeSection={navState.activeSection} />
      <div className={styles.main}>
        <div ref={setBackdropHost} className={styles.backdropHost} aria-hidden="true" />
        <main ref={contentRef} className={styles.content} tabIndex={-1}>
          <AnimeDetailsBackdropHostContext.Provider value={backdropHost}>
            <Suspense
              fallback={
                <div className="spinner-container" aria-busy="true">
                  <LoadingSpinner size={48} label={t('common.loadingUpper')} />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </AnimeDetailsBackdropHostContext.Provider>
        </main>
        {navState.canGoBack && <BackButton hasHistoryBack={navState.hasHistoryBack} />}
        <ScrollToTopButton scrollRef={contentRef} />
        <div
          ref={playbackSlotRef}
          className={`${styles.playbackSlot} ${expanded ? styles.playbackSlotExpanded : ''} ${phase === 'settled' ? styles.playbackSlotSettled : ''}`}
          onTransitionEnd={handleSlotTransitionEnd}
        >
          <div className={styles.playbackSlotInner}>
            <PlaybackStatusBar
              presentationEpisode={isPlaybackDockVisible ? playingEp : phase === 'hidden' ? null : lastEpisode}
              exiting={!isPlaybackDockVisible}
              focusTargetRef={contentRef}
            />
          </div>
        </div>
      </div>
      <div
        className={styles.notificationStack}
      >
        <ToastContainer />
      </div>
    </div>
  );
};

export default Layout;
