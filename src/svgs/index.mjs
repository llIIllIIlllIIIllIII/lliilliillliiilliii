import { CARD_DIMENSIONS, THEMES } from './theme.mjs';
import { CARD_PROJECTS, renderCard } from './cards.mjs';
import { HERO_ARIA_LABEL, HERO_DIMENSIONS, renderHero } from './hero.mjs';
import { CONTACT_ARIA_LABEL, CONTACT_DIMENSIONS, renderContact } from './contact.mjs';

/**
 * Declarative list of every SVG asset rendered into the workspace root.
 * `render()` returns a complete, deterministically formatted SVG document.
 */
export const ASSET_DEFINITIONS = Object.freeze([
  Object.freeze({
    filename: 'profile-hero.svg',
    kind: 'hero',
    variant: 'default',
    theme: null,
    width: HERO_DIMENSIONS.width,
    height: HERO_DIMENSIONS.height,
    ariaLabel: HERO_ARIA_LABEL,
    render: renderHero,
  }),
  ...CARD_PROJECTS.flatMap((project) =>
    THEMES.map((theme) =>
      Object.freeze({
        filename: `profile-card-${project.order}-${theme}.svg`,
        kind: 'card',
        variant: theme,
        theme,
        width: CARD_DIMENSIONS.width,
        height: CARD_DIMENSIONS.height,
        ariaLabel: project.title,
        render: () => renderCard({ project, theme }),
      }),
    ),
  ),
  Object.freeze({
    filename: 'profile-contact.svg',
    kind: 'contact',
    variant: 'default',
    theme: null,
    width: CONTACT_DIMENSIONS.width,
    height: CONTACT_DIMENSIONS.height,
    ariaLabel: CONTACT_ARIA_LABEL,
    render: renderContact,
  }),
]);

/**
 * Renders every asset definition into `{ ...definition, content }` records.
 */
export function renderAllAssets() {
  return ASSET_DEFINITIONS.map((definition) => {
    const content = definition.render();

    if (typeof content !== 'string' || content.length === 0) {
      throw new Error(`Template for ${definition.filename} did not return SVG content`);
    }

    return Object.freeze({
      filename: definition.filename,
      kind: definition.kind,
      variant: definition.variant,
      theme: definition.theme,
      width: definition.width,
      height: definition.height,
      ariaLabel: definition.ariaLabel,
      content,
    });
  });
}

export { CARD_PROJECTS, renderCard, renderHero, renderContact };
