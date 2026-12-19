(() => {
  function getActiveProfile() {
    const { keymaps, activeKeymapId } = window.ZState.keymaps || {};
    return keymaps?.[activeKeymapId] || Object.values(keymaps || {})[0] || null;
  }

  function renderDeck() {
    const select = document.getElementById('keymapSelect');
    const pills = document.getElementById('keymapPreviewPills');
    if (!select || !pills) return;

    const { keymaps = {}, activeKeymapId } = window.ZState.keymaps || {};
    select.innerHTML = Object.values(keymaps)
      .map((p) => `<option value="${window.ZUtil.esc(p.id)}" ${p.id === activeKeymapId ? 'selected' : ''}>${window.ZUtil.esc(p.name)}</option>`)
      .join('');

    const active = getActiveProfile();
    pills.innerHTML = (active?.bindings || [])
      .slice(0, 10)
      .map((b) => `<span class="km-pill"><strong>${window.ZUtil.esc(b.key)}</strong> ${window.ZUtil.esc(b.label)}</span>`)
      .join('');
  }

  function renderOverlay() {
    const overlay = document.getElementById('keymapOverlay');
    if (!overlay) return;
    const show = window.ZState.keymapperVisible;
    overlay.classList.toggle('hidden', !show);
    overlay.classList.toggle('editing', show && window.ZState.keymapperEditing);
    if (!show) return;

    const profile = getActiveProfile();
    if (!profile) {
      overlay.innerHTML = '';
      return;
    }

    overlay.innerHTML = (profile.bindings || [])
      .map(
        (b) => `
        <div class="km-node" data-key="${window.ZUtil.esc(b.key)}" data-id="${window.ZUtil.esc(b.id)}"
             style="left:${(b.x * 100).toFixed(1)}%; top:${(b.y * 100).toFixed(1)}%;"
             title="${window.ZUtil.esc(b.label)} (drag to reposition)">
          <span>${window.ZUtil.esc(b.key)}</span>
        </div>`
      )
      .join('');

    overlay.querySelectorAll('.km-node').forEach((node) => {
      let dragging = false;
      node.addEventListener('pointerdown', (e) => {
        dragging = true;
        node.setPointerCapture(e.pointerId);
        e.stopPropagation();
      });
      node.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const rect = overlay.getBoundingClientRect();
        const nx = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
        const ny = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
        node.style.left = `${(nx * 100).toFixed(1)}%`;
        node.style.top = `${(ny * 100).toFixed(1)}%`;
        const b = profile.bindings.find((item) => item.id === node.dataset.id);
        if (b) {
          b.x = nx;
          b.y = ny;
        }
      });
      node.addEventListener('pointerup', async () => {
        if (!dragging) return;
        dragging = false;
        await window.ZApi.dispatch('keymaps:save', { profile });
        window.ZUtil.toast('Saved touch key position', 'success', 1500);
      });
    });
  }

  function handleKeyDown(e) {
    if (!window.ZState.keymapperVisible) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    const norm = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
    const node = document.querySelector(`.km-node[data-key="${CSS.escape(norm)}"]`);
    if (node) {
      node.classList.add('active-press');
      setTimeout(() => node.classList.remove('active-press'), 140);
      const hasAdb = window.ZState.status?.adb?.devices?.some((d) => d.state === 'device');
      if (hasAdb) {
        window.ZApi.dispatch('keymaps:press', { key: norm, sendToAdb: true }).catch(() => {});
      }
    }
  }

  function toggle() {
    window.ZState.keymapperVisible = !window.ZState.keymapperVisible;
    window.ZState.keymapperEditing = window.ZState.keymapperVisible;
    document.getElementById('btnKeymapperToggle')?.classList.toggle('active', window.ZState.keymapperVisible);
    renderOverlay();
  }

  window.addEventListener('keydown', handleKeyDown);
  window.ZKeymapper = { renderDeck, renderOverlay, toggle, getActiveProfile };
})();
