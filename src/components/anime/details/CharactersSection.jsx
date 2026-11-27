import { memo } from "react";
import { useTranslation } from "react-i18next";
import styles from "../../../pages/AnimeDetails.module.css";
import layout from "./CharactersSection.module.css";
import Tooltip from "../../ui/Tooltip";

export const CharactersSection = memo(function CharactersSection({ characters }) {
  const { t } = useTranslation();

  if (!Array.isArray(characters) || characters.length === 0) {
    return null;
  }

  return (
    <div className={styles.charactersContainer}>
      <h2 className={styles.charactersTitle} id="anime-characters-heading">
        {t("pages.animeDetails.info.charactersHeading")}
      </h2>

      <div className={styles.charactersGrid}>
        {characters.map((char) => {
          const isMain = char.role === "MAIN";
          const roleLabel = isMain
            ? t("pages.animeDetails.info.roleMain")
            : t("pages.animeDetails.info.roleSupporting");

          return (
            <div
              key={char.id}
              className={styles.characterCard}
              data-role={isMain ? "main" : "supporting"}
              data-has-va={char.voiceActor ? "true" : "false"}
            >
              <div className={styles.characterSide}>
                <div className={styles.characterAvatarWrap}>
                  {char.image ? (
                    <img
                      src={char.image}
                      alt={char.name}
                      className={styles.characterAvatar}
                      draggable={false}
                      loading="lazy"
                      fetchPriority="low"
                      decoding="async"
                    />
                  ) : (
                    <div className={styles.characterAvatarFallback}>?</div>
                  )}
                </div>
                <div className={styles.characterInfo}>
                  <Tooltip content={char.name} onlyWhenTruncated className={layout.nameTooltip}>
                    {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- El foco permite leer nombres truncados con teclado mediante el tooltip. */}
                    <span className={styles.characterName} tabIndex={0}>
                      {char.name}
                    </span>
                  </Tooltip>
                  <span
                    className={`${styles.characterRoleTag} ${
                      isMain ? styles.roleMain : styles.roleSupporting
                    }`}
                  >
                    {roleLabel}
                  </span>
                </div>
              </div>

              {char.voiceActor && (
                <div className={styles.voiceActorSide}>
                  <div className={styles.voiceActorInfo}>
                    <Tooltip content={char.voiceActor.name} onlyWhenTruncated className={layout.nameTooltip}>
                      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- El foco permite leer nombres truncados con teclado mediante el tooltip. */}
                      <span className={styles.voiceActorName} tabIndex={0}>
                        {char.voiceActor.name}
                      </span>
                    </Tooltip>
                    <span className={styles.voiceActorTag}>
                      {t("pages.animeDetails.info.voiceActorTag")}
                    </span>
                  </div>
                  <div className={styles.voiceActorAvatarWrap}>
                    {char.voiceActor.image ? (
                      <img
                        src={char.voiceActor.image}
                        alt={char.voiceActor.name}
                        className={styles.voiceActorAvatar}
                        draggable={false}
                        loading="lazy"
                        fetchPriority="low"
                        decoding="async"
                      />
                    ) : (
                      <div className={styles.voiceActorAvatarFallback}>VA</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});
