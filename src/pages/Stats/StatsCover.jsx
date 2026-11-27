import { useState } from "react";
import { useTranslation } from "react-i18next";
import PropTypes from "prop-types";

function StatsCover({ src, imageClassName, fallbackClassName }) {
  const { t } = useTranslation();
  const [failedSrc, setFailedSrc] = useState(null);

  if (!src || failedSrc === src) {
    return <div className={fallbackClassName}>{t("common.noCover")}</div>;
  }

  return (
    <img
      src={src}
      alt=""
      className={imageClassName}
      loading="lazy"
      draggable={false}
      onError={() => setFailedSrc(src)}
    />
  );
}

StatsCover.propTypes = {
  src: PropTypes.string,
  imageClassName: PropTypes.string.isRequired,
  fallbackClassName: PropTypes.string.isRequired,
};

export default StatsCover;
