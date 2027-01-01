import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiPeople from '~icons/mdi/account-group-outline';
import IconMdiArchive from '~icons/mdi/archive-outline';
import IconMdiAutoFix from '~icons/mdi/auto-fix';
import IconMdiBookshelf from '~icons/mdi/bookshelf';
import IconMdiBoxShadow from '~icons/mdi/box-shadow';
import IconMdiCamera from '~icons/mdi/camera-outline';
import IconMdiCash from '~icons/mdi/cash-multiple';
import IconMdiChat from '~icons/mdi/chat-outline';
import IconMdiChip from '~icons/mdi/chip';
import IconMdiClipboardList from '~icons/mdi/clipboard-list-outline';
import IconMdiCodeBraces from '~icons/mdi/code-braces';
import IconMdiCog from '~icons/mdi/cog-outline';
import IconMdiCompass from '~icons/mdi/compass-outline';
import IconMdiCow from '~icons/mdi/cow';
import IconMdiCubeOutline from '~icons/mdi/cube-outline';
import IconMdiCubeScan from '~icons/mdi/cube-scan';
import IconMdiDiamond from '~icons/mdi/diamond-stone';
import IconMdiEarth from '~icons/mdi/earth';
import IconMdiDevil from '~icons/mdi/emoticon-devil-outline';
import IconMdiSmile from '~icons/mdi/emoticon-happy-outline';
import IconMdiFeather from '~icons/mdi/feather';
import IconMdiFlower from '~icons/mdi/flower-outline';
import IconMdiFood from '~icons/mdi/food-apple-outline';
import IconMdiFormatFont from '~icons/mdi/format-font';
import IconMdiGamepad from '~icons/mdi/gamepad-variant-outline';
import IconMdiGauge from '~icons/mdi/gauge';
import IconMdiGaugeFull from '~icons/mdi/gauge-full';
import IconMdiGaugeLow from '~icons/mdi/gauge-low';
import IconMdiMountain from '~icons/mdi/image-filter-hdr-outline';
import IconMdiImage from '~icons/mdi/image-outline';
import IconMdiLeaf from '~icons/mdi/leaf';
import IconMdiLightbulb from '~icons/mdi/lightbulb-on-outline';
import IconMdiMapMarkerQuestion from '~icons/mdi/map-marker-question-outline';
import IconMdiMirror from '~icons/mdi/mirror';
import IconMdiPalette from '~icons/mdi/palette-outline';
import IconMdiPaw from '~icons/mdi/paw';
import IconMdiPot from '~icons/mdi/pot-steam-outline';
import IconMdiPuzzle from '~icons/mdi/puzzle-outline';
import IconMdiRay from '~icons/mdi/ray-start-arrow';
import IconMdiRocket from '~icons/mdi/rocket-launch-outline';
import IconMdiShape from '~icons/mdi/shape-outline';
import IconMdiSprout from '~icons/mdi/sprout-outline';
import IconMdiSword from '~icons/mdi/sword';
import IconMdiSwordCross from '~icons/mdi/sword-cross';
import IconMdiTextureBox from '~icons/mdi/texture-box';
import IconMdiToyBrick from '~icons/mdi/toy-brick-outline';
import IconMdiTrain from '~icons/mdi/train-car';
import IconMdiTranslate from '~icons/mdi/translate';
import IconMdiTree from '~icons/mdi/tree-outline';
import IconMdiTrophy from '~icons/mdi/trophy-outline';
import IconMdiTune from '~icons/mdi/tune-variant';
import IconMdiDashboard from '~icons/mdi/view-dashboard-outline';
import IconMdiVolume from '~icons/mdi/volume-high';
import IconMdiCloudSun from '~icons/mdi/weather-partly-cloudy';
import IconMdiSun from '~icons/mdi/white-balance-sunny';
import IconMdiWizardHat from '~icons/mdi/wizard-hat';
import IconMdiWrench from '~icons/mdi/wrench-outline';

export type CategoryIcon = Component<ComponentProps<'svg'>>;

/** One set for every content type, by the id of a category. Resolutions and loaders have none. */
const CATEGORY_ICONS: Readonly<Record<string, CategoryIcon>> = {
  adventure: IconMdiCompass,
  atmosphere: IconMdiCloudSun,
  audio: IconMdiVolume,
  blocks: IconMdiToyBrick,
  bloom: IconMdiSun,
  cartoon: IconMdiSmile,
  challenging: IconMdiTrophy,
  'colored-lighting': IconMdiLightbulb,
  combat: IconMdiSwordCross,
  'core-shaders': IconMdiCodeBraces,
  cursed: IconMdiDevil,
  decoration: IconMdiFlower,
  economy: IconMdiCash,
  entities: IconMdiCow,
  environment: IconMdiTree,
  equipment: IconMdiSword,
  fantasy: IconMdiWizardHat,
  foliage: IconMdiLeaf,
  fonts: IconMdiFormatFont,
  food: IconMdiFood,
  'game-mechanics': IconMdiCog,
  gui: IconMdiDashboard,
  high: IconMdiGaugeFull,
  items: IconMdiDiamond,
  'kitchen-sink': IconMdiPot,
  library: IconMdiBookshelf,
  lightweight: IconMdiFeather,
  locale: IconMdiTranslate,
  low: IconMdiGaugeLow,
  magic: IconMdiAutoFix,
  management: IconMdiClipboardList,
  medium: IconMdiGauge,
  minigame: IconMdiGamepad,
  mobs: IconMdiPaw,
  modded: IconMdiPuzzle,
  models: IconMdiCubeScan,
  multiplayer: IconMdiPeople,
  optimization: IconMdiRocket,
  'path-tracing': IconMdiRay,
  pbr: IconMdiTextureBox,
  potato: IconMdiSprout,
  quests: IconMdiMapMarkerQuestion,
  realistic: IconMdiMountain,
  reflections: IconMdiMirror,
  screenshot: IconMdiCamera,
  'semi-realistic': IconMdiImage,
  shadows: IconMdiBoxShadow,
  simplistic: IconMdiShape,
  social: IconMdiChat,
  storage: IconMdiArchive,
  technology: IconMdiChip,
  themed: IconMdiPalette,
  transportation: IconMdiTrain,
  tweaks: IconMdiTune,
  utility: IconMdiWrench,
  'vanilla-like': IconMdiCubeOutline,
  worldgen: IconMdiEarth,
};

/** A source may send any id: one that is not known here has no icon. */
export const getCategoryIcon = (category: string): CategoryIcon | undefined =>
  Object.hasOwn(CATEGORY_ICONS, category)
    ? CATEGORY_ICONS[category]
    : undefined;
