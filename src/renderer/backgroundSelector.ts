import type { BackgroundImageCrop, CardConfig, CardType } from '../shared/types.js';
import type { AssetStore } from '../storage/assetStore.js';
import type { ConfigStore } from '../storage/configStore.js';

const DEFAULT_CROP: BackgroundImageCrop = {
  posX: 50,
  posY: 50,
  scale: 1,
};

export interface ResolveBackgroundOptions {
  guildId: string;
  type: CardType;
  configStore: ConfigStore;
  assetStore: AssetStore;
  lastRandomMap?: Map<string, string>;
  rng?: () => number;
}

export async function resolveCardBackgroundForSend(
  cardConfig: CardConfig,
  options: ResolveBackgroundOptions,
): Promise<CardConfig> {
  const { background } = cardConfig;
  if (background.type !== 'image' || background.imageMode === 'fixed') {
    return cardConfig;
  }

  const { guildId, type, configStore, assetStore, lastRandomMap, rng = Math.random } = options;

  const existingAssets = await assetStore.listAssets('backgrounds');
  const existingSet = new Set(existingAssets.map((item) => item.filename));

  const validFiles: string[] = [];
  const seen = new Set<string>();
  for (const filename of background.imageFiles) {
    if (existingSet.has(filename) && !seen.has(filename)) {
      validFiles.push(filename);
      seen.add(filename);
    }
  }

  if (validFiles.length === 0) {
    if (background.imageFile && existingSet.has(background.imageFile)) {
      const crop = background.imageCrops[background.imageFile];
      if (!crop) return cardConfig;
      return {
        ...cardConfig,
        background: {
          ...background,
          imagePosX: crop.posX,
          imagePosY: crop.posY,
          imageScale: crop.scale,
        },
      };
    }
    return cardConfig;
  }

  let pickedFile: string;
  if (background.imageMode === 'rotate') {
    const idx = await configStore.advanceRotationIndex(guildId, type, validFiles.length);
    pickedFile = validFiles[idx];
  } else {
    const key = `${guildId}:${type}`;
    const lastPicked = lastRandomMap?.get(key);
    const candidates =
      validFiles.length >= 2 && lastPicked
        ? validFiles.filter((file) => file !== lastPicked)
        : validFiles;
    const clampedRand = Math.min(0.9999999, Math.max(0, rng()));
    const idx = Math.floor(clampedRand * candidates.length);
    pickedFile = candidates[idx] ?? validFiles[0];
    lastRandomMap?.set(key, pickedFile);
  }

  const crop = background.imageCrops[pickedFile] ?? DEFAULT_CROP;
  return {
    ...cardConfig,
    background: {
      ...background,
      imageFile: pickedFile,
      imagePosX: crop.posX,
      imagePosY: crop.posY,
      imageScale: crop.scale,
    },
  };
}
