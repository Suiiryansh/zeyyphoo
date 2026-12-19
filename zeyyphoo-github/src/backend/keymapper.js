'use strict';

function normalizeKeyName(key) {
  const raw = String(key ?? '');
  if (raw === ' ' || raw.toLowerCase() === 'space') return 'Space';
  const k = raw.trim();
  return k.length === 1 ? k.toUpperCase() : k;
}

class KeymapperService {
  constructor(configStore) {
    this.configStore = configStore;
  }

  getAll() {
    const store = this.configStore.getStore();
    return {
      keymaps: store.keymaps || {},
      activeKeymapId: store.activeKeymapId || 'default_fps',
    };
  }

  saveProfile(profile) {
    if (!profile || !profile.id) throw new Error('Keymap profile requires an id.');
    const safeId = String(profile.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
    const bindings = Array.isArray(profile.bindings)
      ? profile.bindings.slice(0, 32).map((b, idx) => ({
          id: String(b.id || `b_${idx}`).replace(/[^a-zA-Z0-9_-]/g, '_'),
          key: normalizeKeyName(b.key || 'E'),
          label: String(b.label || b.key || 'Action').slice(0, 24),
          x: Math.max(0.02, Math.min(0.98, Number(b.x) || 0.5)),
          y: Math.max(0.02, Math.min(0.98, Number(b.y) || 0.5)),
          type: b.type === 'swipe' ? 'swipe' : 'tap',
        }))
      : [];

    const store = this.configStore.getStore();
    const keymaps = { ...(store.keymaps || {}) };
    keymaps[safeId] = {
      id: safeId,
      name: String(profile.name || safeId).slice(0, 64),
      game: String(profile.game || 'Android Game').slice(0, 64),
      screenWidth: Math.max(320, Number(profile.screenWidth) || 1080),
      screenHeight: Math.max(320, Number(profile.screenHeight) || 2400),
      bindings,
    };
    this.configStore.replaceStoreKey('keymaps', keymaps);
    return keymaps[safeId];
  }

  setActive(id) {
    const store = this.configStore.getStore();
    if (!store.keymaps?.[id]) throw new Error(`Keymap not found: ${id}`);
    this.configStore.replaceStoreKey('activeKeymapId', id);
    return { activeKeymapId: id, profile: store.keymaps[id] };
  }

  resolveKeyTap(key, profileId, resolution) {
    const store = this.configStore.getStore();
    const id = profileId || store.activeKeymapId;
    const profile = store.keymaps?.[id];
    if (!profile) return null;
    const norm = normalizeKeyName(key);
    const binding = (profile.bindings || []).find((b) => normalizeKeyName(b.key) === norm);
    if (!binding) return null;
    const width = Number(resolution?.width) || profile.screenWidth || 1080;
    const height = Number(resolution?.height) || profile.screenHeight || 2400;
    return {
      binding,
      x: Math.round(binding.x * width),
      y: Math.round(binding.y * height),
    };
  }
}

module.exports = { KeymapperService, normalizeKeyName };
