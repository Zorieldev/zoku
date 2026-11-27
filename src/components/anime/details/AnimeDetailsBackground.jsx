import { memo, useContext, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import styles from '../../../pages/AnimeDetails.module.css';
import { AnimeDetailsBackdropHostContext } from './AnimeDetailsBackdropHostContext';

// El color llega por la variable CSS --anime-accent (container o host del backdrop).
export const AnimeDetailsBackground = memo(function AnimeDetailsBackground({ image }) {
  const host = useContext(AnimeDetailsBackdropHostContext);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [image]);

  const background = (
    <div className={`${styles.detailsBackground} ${host ? styles.detailsBackgroundStationary : ''}`.trim()} aria-hidden="true">
      {Boolean(image) && !hasError && (
        <img
          className={styles.detailsBackgroundBlur}
          src={image}
          alt=""
          decoding="async"
          onError={() => setHasError(true)}
        />
      )}
    </div>
  );

  return host ? createPortal(background, host) : background;
});
