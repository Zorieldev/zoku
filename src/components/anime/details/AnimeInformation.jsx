import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import styles from "../../../pages/AnimeDetails.module.css";
import { CharactersSection } from "./CharactersSection";
import { ChevronDownIcon } from "../../icons";

function getTechnicalData(anime = {}, t, locale) {
  const director = Array.isArray(anime.staff)
    ? anime.staff.find((staff) => staff.role?.toLowerCase().includes("director"))?.name
    : null;
  const source = anime.source
    ? t("pages.animeDetails.sources." + String(anime.source).toUpperCase(), {
        defaultValue: anime.source,
      })
    : null;
  const formatCount = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const count = Number(value);
    return Number.isFinite(count) && count > 0 ? count.toLocaleString(locale) : null;
  };

  return [
    [t("pages.animeDetails.info.director"), director],
    [t("pages.animeDetails.info.premiered"), anime.airedDate],
    [t("pages.animeDetails.info.source"), source],
    [t("pages.animeDetails.info.members"), formatCount(anime.members)],
    [t("pages.animeDetails.info.favorites"), formatCount(anime.favorites)],
  ].filter(([, value]) => {
    if (value === null || value === undefined || value === "") return false;
    return !["n/a", "—"].includes(String(value).trim().toLowerCase());
  });
}

export const AnimeInformation = memo(function AnimeInformation({ anime, synopsis, relationsContent }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === "en" ? "en-US" : "es-ES";
  const technicalData = useMemo(() => getTechnicalData(anime, t, locale), [anime, t, locale]);
  const characters = Array.isArray(anime?.characters) ? anime.characters : [];
  const identity = anime?.malId || anime?.mal_id || anime?.anilistId || anime?.id || anime?.title;

  const normalizedSynopsis = synopsis ? synopsis.trim().toLowerCase() : "";
  const localizedUnavailable = String(t("pages.errors.synopsisUnavailable") || "").trim().toLowerCase();
  const hasUsableSynopsis = Boolean(
    normalizedSynopsis &&
    normalizedSynopsis !== "sinopsis no disponible." &&
    normalizedSynopsis !== "synopsis not available." &&
    normalizedSynopsis !== localizedUnavailable
  );

  return (
    <div className={styles.discoveryContainer}>
      <section className={styles.informationSection} aria-labelledby="anime-synopsis-heading">
        {hasUsableSynopsis ? (
          <details className={styles.discoverySynopsisCard} open key={identity}>
            <summary className={styles.discoverySynopsisSummary}>
              <h2 className={styles.synopsisTitle} id="anime-synopsis-heading">
                {t("pages.animeDetails.info.synopsisTitle")}
              </h2>
              <span className={styles.synopsisToggle}>
                <span className={styles.hintClosed}>{t("pages.animeDetails.info.showSynopsis")}</span>
                <span className={styles.hintOpen}>{t("pages.animeDetails.info.hideSynopsis")}</span>
                <ChevronDownIcon size={15} className={styles.synopsisChevron} />
              </span>
            </summary>
            <div className={styles.discoverySynopsisBody}>
              <p className={styles.discoverySynopsisText}>{synopsis}</p>
            </div>
          </details>
        ) : (
          <>
            <h2 className={styles.synopsisTitle} id="anime-synopsis-heading">
              {t("pages.animeDetails.info.synopsisTitle")}
            </h2>
            <p className={styles.informationEmpty}>{t("pages.animeDetails.info.noSynopsis")}</p>
          </>
        )}
      </section>

      {technicalData.length > 0 && (
        <section className={styles.informationSection} aria-labelledby="anime-technical-heading">
          <h2 className={styles.informationTitle} id="anime-technical-heading">
            {t("pages.animeDetails.info.technicalHeading")}
          </h2>
          <dl className={styles.technicalMetadataGrid}>
            {technicalData.map(([label, value]) => (
              <div className={styles.technicalMetadataItem} key={label}>
                <dt className={styles.technicalMetadataLabel}>{label}</dt>
                <dd className={styles.technicalMetadataValue}>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className={styles.informationSection} aria-labelledby="anime-characters-heading">
        {characters.length > 0 ? (
          <CharactersSection characters={characters} />
        ) : (
          <>
            <h2 className={styles.charactersTitle} id="anime-characters-heading">
              {t("pages.animeDetails.info.charactersHeading")}
            </h2>
            <p className={styles.informationEmpty}>{t("pages.animeDetails.info.noCast")}</p>
          </>
        )}
      </section>

      {relationsContent}
    </div>
  );
});
