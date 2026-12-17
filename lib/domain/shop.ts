// Boutique d'accessoires de l'avatar (CDC §6.3, 2) : 8 objets cosmétiques payés en Water Coins.
// Règles pures (catalogue, achat possible, équipement) ; l'écriture en base est dans lib/server/shop.ts.

export type ShopSlot = 'WEARABLE' | 'DECOR';

export interface ShopItem {
  id: string;
  name: string;
  slot: ShopSlot;
  /** Prix en Water Coins (30 à 150). */
  price: number;
  description: string;
}

export const SHOP_ITEMS = [
  { id: 'bonnet', name: 'Bonnet de bain', slot: 'WEARABLE', price: 30, description: 'Le classique de la piscine, version Goutti.' },
  { id: 'lunettes', name: 'Lunettes de plongée', slot: 'WEARABLE', price: 45, description: 'Pour garder l’œil sur chaque litre.' },
  { id: 'bouee', name: 'Bouée', slot: 'WEARABLE', price: 60, description: 'Rayée, gonflée, prête pour l’été.' },
  { id: 'couronne', name: 'Couronne', slot: 'WEARABLE', price: 150, description: 'Réservée aux champions de la régularité.' },
  { id: 'decor-plage', name: 'Décor plage', slot: 'DECOR', price: 40, description: 'Vagues lumineuses sous les étoiles.' },
  { id: 'decor-foret', name: 'Décor forêt', slot: 'DECOR', price: 70, description: 'Fougères et champignons phosphorescents.' },
  { id: 'decor-abysses', name: 'Décor abysses', slot: 'DECOR', price: 90, description: 'Méduses dans les grands fonds.' },
  { id: 'decor-espace', name: 'Décor espace', slot: 'DECOR', price: 120, description: 'Constellations et nébuleuses.' },
] as const satisfies readonly ShopItem[];

export type ShopItemId = (typeof SHOP_ITEMS)[number]['id'];

export const SHOP_SLOTS: Record<ShopSlot, string> = { WEARABLE: 'Accessoire', DECOR: 'Décor' };

export function findItem(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((i) => i.id === id);
}

export const isShopItemId = (id: string): id is ShopItemId => findItem(id) !== undefined;

export type PurchaseCheck = { ok: true } | { ok: false; reason: 'unknown_item' | 'already_owned' | 'insufficient_coins'; missing?: number };

/** Can a profile with this balance and these items buy `itemId`? */
export function canPurchase(coins: number, owned: readonly string[], itemId: string): PurchaseCheck {
  const item = findItem(itemId);
  if (!item) return { ok: false, reason: 'unknown_item' };
  if (owned.includes(item.id)) return { ok: false, reason: 'already_owned' };
  if (coins < item.price) return { ok: false, reason: 'insufficient_coins', missing: item.price - coins };
  return { ok: true };
}

export interface Equipped {
  wearable: ShopItemId | null;
  decor: ShopItemId | null;
}

/** Reads the stored `avatar_equipped` column, ignoring unknown or unowned items and keeping one per slot. */
export function equippedFrom(stored: readonly string[] | null | undefined, owned: readonly string[]): Equipped {
  const out: Equipped = { wearable: null, decor: null };
  for (const id of stored ?? []) {
    const item = findItem(id);
    if (!item || !owned.includes(item.id)) continue;
    const key = item.slot === 'WEARABLE' ? 'wearable' : 'decor';
    out[key] ??= item.id as ShopItemId;
  }
  return out;
}

/**
 * Equips an owned item (replacing the one in the same slot), or takes it off if it is already worn.
 * Returns the list to store, or null when the item is unknown or not owned.
 */
export function toggleEquip(current: Equipped, owned: readonly string[], itemId: string): string[] | null {
  const item = findItem(itemId);
  if (!item || !owned.includes(item.id)) return null;
  const key = item.slot === 'WEARABLE' ? 'wearable' : 'decor';
  const next: Equipped = { ...current, [key]: current[key] === item.id ? null : item.id };
  return [next.wearable, next.decor].filter((v): v is ShopItemId => v !== null);
}
