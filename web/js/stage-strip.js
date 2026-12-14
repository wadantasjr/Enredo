Enredo.stageStrip = ((app) => {
  'use strict';

  const { $, esc, icon } = app.dom;
  const { t, tx } = app.preferences;

  // A collapsible row of narrative stages under the diagram.
  function render() {
    const strip = $('stageStrip');
    const p = app.store.project();
    const visible = !!p && !app.session.atHome && app.session.hasMapView() && !!app.store.chapter() && !app.workspace.mapImageOnly();
    const usage = visible ? app.narrative.narrativeUsage(p) : null;
    strip.hidden = !visible || !usage.model.stages.length;
    if (strip.hidden) return;
    const collapsed = app.session.stageStripCollapsed;
    const selected = app.store.selectedNode();
    const selectedStage = selected?.narrativeStage?.modelId === usage.model.id ? selected.narrativeStage.stepId : null;
    $('stageStripToggle').setAttribute('aria-expanded',!collapsed);
    $('stageStripToggle').innerHTML = icon(collapsed ? 'right' : 'chevron') + '<span>' + tx('structure') + '</span><small class="clip">' +
      esc(app.structure.narrativeText(usage.model.name)) + ' · ' + tx('stageUsage',{used:usage.used,total:usage.total}) + '</small>';
    const list = $('stageStripList');
    list.hidden = collapsed;
    if (collapsed) return;
    list.innerHTML = usage.model.stages.map(stage => {
      const count = usage.byStage.get(stage.id).length;
      const name = app.structure.narrativeText(stage.name);
      return '<button type="button" class="stage-chip' + (count ? '' : ' empty') + (stage.parentId ? ' sub' : '') +
        (stage.id === selectedStage ? ' current' : '') + '" draggable="true" data-stage-id="' + esc(stage.id) + '" title="' +
        esc(name + ' · ' + app.workspace.countText(count,'countNode')) + '"><span class="clip">' + esc(name) + '</span><span class="count">' +
        count + '</span></button>';
    }).join('') + '<p class="stage-strip-hint">' + tx(app.platform.touchInput() ? 'stageStripTouchHint' : 'stageStripHint') + '</p>';
  }

  function visitStage(stageId) {
    const p = app.store.project(), usage = app.narrative.narrativeUsage(p);
    const beats = usage.byStage.get(stageId) ?? [];
    if (!beats.length) {
      app.preferences.flash('stageNoBeats');
      return;
    }
    const current = beats.findIndex(node => node.id === app.session.selection);
    const next = beats.at((current + 1) % beats.length);
    app.session.focusEntity = null;
    app.workspace.inspect(next.id,true);
  }

  function bindEvents() {
    $('stageStripToggle').addEventListener('click',() => {
      app.session.stageStripCollapsed = !app.session.stageStripCollapsed;
      render();
    });
    const list = $('stageStripList');
    list.addEventListener('click',event => {
      const chip = event.target.closest('[data-stage-id]');
      if (!chip) return;
      // On touch the tap picks the stage to place on a card; the Structure view still lists its beats.
      if (app.platform.touchInput()) app.castPanel.startPlacing({kind:'stage',id:chip.dataset.stageId});
      else visitStage(chip.dataset.stageId);
    });
    list.addEventListener('dragstart',event => {
      const chip = event.target.closest('[data-stage-id]');
      if (chip) app.castPanel.startDrag(event,{kind:'stage',id:chip.dataset.stageId},chip.textContent.trim());
    });
  }

  return {
    bindEvents,
    render
  };
})(Enredo);
