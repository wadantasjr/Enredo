Enredo.castPanel = ((app) => {
  'use strict';

  const { $, esc, icon, option } = app.dom;
  const { t, tx } = app.preferences;

  const dragType = 'application/x-enredo';
  const tabs = ['chapters','cast','world'];
  let worldFilter = 'all';
  // Touch screens cannot drag from the side panel, so a tap picks an item and the next tap on a card places it.
  let placingItem = null;
  // The beat selected before a character or entry took over the details panel.
  let lastBeat = null;

  const project = () => app.store.project();
  const entryName = entry => entry?.name?.trim() || t('untitled');

  function beatsWithCharacter(p,id) {
    return p.nodes.filter(node => (node.participants ?? []).some(person => person.characterId === id));
  }

  function beatsWithEntry(p,entry) {
    const ids = new Set(entry.references.filter(reference => reference.kind === 'node').map(reference => reference.id));
    return p.nodes.filter(node => ids.has(node.id));
  }

  function itemButton(kind,id,label,details,avatarMarkup,active) {
    return '<li><button type="button" class="cast-item' + (active ? ' active' : '') + '" draggable="true" data-cast-kind="' + kind +
      '" data-cast-id="' + esc(id) + '"' + (active ? ' aria-current="true"' : '') + '>' + avatarMarkup +
      '<span class="cast-item-copy"><strong class="clip">' + esc(label) + '</strong><small class="clip">' + esc(details) + '</small></span>' +
      '<span class="cast-item-grip" aria-hidden="true">' + icon('move') + '</span></button></li>';
  }

  function renderCast(p) {
    const focus = app.session.focusEntity;
    const people = p.characters ?? [];
    const list = people.map(character => itemButton('character',character.id,character.name,
      app.workspace.countText(beatsWithCharacter(p,character.id).length,'countNode'),app.characters.avatar(character,p,'small'),
      focus?.kind === 'character' && focus.id === character.id)).join('');
    return '<div class="side-section"><span class="side-label">' + tx('characters') + '</span><div class="chapter-section-actions">' +
      '<button type="button" class="icon-btn small" data-cast-action="new-character" title="' + tx('newCharacter') + '" aria-label="' +
      tx('newCharacter') + '">' + icon('plus') + '</button></div></div>' +
      (list ? '<p class="hint side-hint">' + tx(app.platform.touchInput() ? 'castTouchHint' : 'castDragHint') + '</p><ul class="cast-list">' + list + '</ul>' :
        '<p class="hint side-hint">' + tx('castEmpty') + '</p>');
  }

  function renderWorld(p) {
    const focus = app.session.focusEntity;
    const entries = (p.worldEntries ?? []).filter(entry => worldFilter === 'all' || entry.category === worldFilter);
    const list = entries.map(entry => itemButton('universe',entry.id,entryName(entry),
      t('worldCategory-' + entry.category) + ' · ' + app.workspace.countText(beatsWithEntry(p,entry).length,'countNode'),
      '<span class="cast-world-icon" aria-hidden="true">' + icon('globe') + '</span>',
      focus?.kind === 'universe' && focus.id === entry.id)).join('');
    const filter = '<label class="cast-filter"><span class="sr-only">' + tx('worldAllCategories') + '</span><select id="castWorldFilter">' +
      option('all',t('worldAllCategories'),worldFilter === 'all') + app.universeData.categories.map(category =>
        option(category,t('worldCategory-' + category),category === worldFilter)).join('') + '</select></label>';
    return '<div class="side-section"><span class="side-label">' + tx('universe') + '</span><div class="chapter-section-actions">' +
      '<button type="button" class="icon-btn small" data-world-action="create" title="' + tx('newWorldEntry') + '" aria-label="' +
      tx('newWorldEntry') + '">' + icon('plus') + '</button></div></div>' + filter +
      (list ? '<p class="hint side-hint">' + tx(app.platform.touchInput() ? 'worldTouchHint' : 'worldDragHint') + '</p><ul class="cast-list">' + list + '</ul>' :
        '<p class="hint side-hint">' + tx(p.worldEntries?.length ? 'universeNoMatches' : 'worldEmpty') + '</p>');
  }

  function render() {
    const p = project();
    if (!p || app.session.atHome) return;
    const active = tabs.includes(app.session.sideTab) ? app.session.sideTab : 'chapters';
    for (const tab of tabs) {
      const button = $('sideTab-' + tab), pane = $('sidePane-' + tab);
      button.classList.toggle('active',tab === active);
      button.setAttribute('aria-selected',tab === active);
      button.tabIndex = tab === active ? 0 : -1;
      pane.hidden = tab !== active;
    }
    if (active === 'cast') $('sidePane-cast').innerHTML = renderCast(p);
    if (active === 'world') $('sidePane-world').innerHTML = renderWorld(p);
  }

  function focusedEntity(p = project()) {
    const focus = app.session.focusEntity;
    if (!focus || !p) return null;
    if (focus.kind === 'character') {
      const character = p.characters?.find(item => item.id === focus.id);
      return character ? {kind:'character',record:character} : null;
    }
    const entry = p.worldEntries?.find(item => item.id === focus.id);
    return entry ? {kind:'universe',record:entry} : null;
  }

  function beatList(p,beats) {
    if (!beats.length) return '<p class="hint">' + tx('noLinkedBeats') + '</p>';
    const chapters = new Map(p.chapters.map(chapter => [chapter.id,chapter.title]));
    return '<div class="path-list">' + beats.map(node => '<div class="path-item"><button class="path-target" data-target="' + esc(node.id) +
      '">' + icon(node.kind) + '<span class="clip"><span class="clip">' + esc(node.title || t('untitled')) + '</span><small class="clip">' +
      esc(chapters.get(node.chapter) ?? '') + '</small></span></button></div>').join('') + '</div>';
  }

  function placeActions(p,kind,id) {
    const beat = lastBeat && p.nodes.find(node => node.id === lastBeat);
    const canPlace = app.session.hasMapView() && !!app.store.chapter() && !app.workspace.mapImageOnly();
    return (beat ? '<button type="button" class="btn" data-focus-add="' + kind + '" data-focus-id="' + esc(id) + '">' + icon('plus') + ' ' +
      tx('addToBeat',{name:beat.title || t('untitled')}) + '</button>' : '') +
      (canPlace ? '<button type="button" class="btn" data-focus-place="' + kind + '" data-focus-id="' + esc(id) + '">' + icon('link') + ' ' +
        tx('chooseBeatToAdd') + '</button>' : '');
  }

  // Short profile shown in the details panel while a character or universe entry is selected.
  function renderFocus() {
    const p = project(), focus = focusedEntity(p);
    if (!focus) return '';
    if (focus.kind === 'character') {
      const character = focus.record, beats = beatsWithCharacter(p,character.id);
      return '<div class="entity-summary"><div class="entity-summary-head">' + app.characters.avatar(character,p,'normal') +
        '<div><strong>' + esc(character.name) + '</strong>' + (character.alias ? '<small>' + esc(character.alias) + '</small>' : '') + '</div></div>' +
        (character.description ? '<p class="entity-summary-text">' + esc(character.description) + '</p>' : '') +
        '<section class="paths"><div class="paths-title"><span>' + tx('appearsIn') + '</span><span class="count">' + beats.length + '</span></div>' +
        beatList(p,beats) + '</section><div class="entity-summary-actions">' + placeActions(p,'character',character.id) +
        '<button type="button" class="btn primary" data-focus-open>' + icon('people') + ' ' + tx('openFullProfile') + '</button></div></div>';
    }
    const entry = focus.record, beats = beatsWithEntry(p,entry);
    const tags = entry.tags.length ? '<p class="entity-summary-tags">' + entry.tags.map(tag => '<span>' + esc(tag) + '</span>').join('') + '</p>' : '';
    return '<div class="entity-summary"><div class="entity-summary-head"><span class="cast-world-icon large" aria-hidden="true">' + icon('globe') +
      '</span><div><strong>' + esc(entryName(entry)) + '</strong><small>' + tx('worldCategory-' + entry.category) + '</small></div></div>' +
      (entry.description ? '<p class="entity-summary-text">' + esc(entry.description) + '</p>' : '') + tags +
      '<section class="paths"><div class="paths-title"><span>' + tx('linkedBeats') + '</span><span class="count">' + beats.length + '</span></div>' +
      beatList(p,beats) + '</section><div class="entity-summary-actions">' + placeActions(p,'universe',entry.id) +
      '<button type="button" class="btn primary" data-focus-open>' + icon('globe') + ' ' + tx('openInUniverse') + '</button></div></div>';
  }

  function focusTitle() {
    const focus = focusedEntity();
    return focus ? t(focus.kind === 'character' ? 'characters' : 'universe') : '';
  }

  function setFocus(kind,id) {
    if (app.store.nodeById(app.session.selection)) lastBeat = app.session.selection;
    app.session.focusEntity = {kind,id};
    app.session.selection = null;
    app.diagram.stopConnect();
    if (app.session.detailsCollapsed) app.session.detailsCollapsed = false;
    app.workspace.render();
  }

  function openFocus() {
    const focus = focusedEntity();
    if (!focus) return;
    if (focus.kind === 'character') app.characters.openCharacter(focus.record.id);
    else app.universe.openEntry(focus.record.id);
  }

  // Dropping a character or universe entry on a card links it to that story beat.
  function dropOnNode(node,payload) {
    const p = project();
    if (payload.kind === 'character') {
      const character = p.characters?.find(item => item.id === payload.id);
      if (!character) return;
      if ((node.participants ?? []).some(person => person.characterId === character.id)) {
        app.preferences.flash('alreadyInBeat');
        return;
      }
      app.store.edit(() => {
        node.participants ??= [];
        node.participants.push({characterId:character.id,phaseId:null,dramaticFunction:''});
        app.session.selection = node.id;
        app.session.inspectorTab = 'cast';
      });
      app.preferences.flash('participantAdded');
    } else if (payload.kind === 'universe') {
      const entry = p.worldEntries?.find(item => item.id === payload.id);
      if (!entry) return;
      if (entry.category === 'location' && node.locationId !== entry.id && !node.locationId) {
        // The first place dropped on a beat becomes its main location.
        app.store.edit(() => {
          app.beatData.setLocation(p,node,entry.id);
          app.session.selection = node.id;
          app.session.inspectorTab = 'cast';
        });
        app.preferences.flash('locationSet');
        return;
      }
      if (entry.references.some(reference => reference.kind === 'node' && reference.id === node.id)) {
        app.preferences.flash('alreadyInBeat');
        return;
      }
      app.store.edit(() => {
        entry.references.push({kind:'node',id:node.id,relation:''});
        app.session.selection = node.id;
        app.session.inspectorTab = 'cast';
      });
      app.preferences.flash('worldLinked');
    } else if (payload.kind === 'stage') {
      const model = app.narrative.activeNarrativeModel(p);
      if (!model.stages.some(stage => stage.id === payload.id)) return;
      if (node.narrativeStage?.modelId === model.id && node.narrativeStage.stepId === payload.id) return;
      app.store.edit(() => {
        node.narrativeStage = {modelId:model.id,stepId:payload.id};
        app.session.selection = node.id;
      });
      app.preferences.flash('stageAssigned');
    }
  }

  function itemLabel(payload) {
    const p = project();
    if (payload.kind === 'character') return p.characters?.find(item => item.id === payload.id)?.name ?? '';
    if (payload.kind === 'universe') return entryName(p.worldEntries?.find(item => item.id === payload.id));
    const stage = app.narrative.activeNarrativeModel(p).stages.find(item => item.id === payload.id);
    return stage ? app.structure.narrativeText(stage.name) : '';
  }

  function renderPlaceNote() {
    const note = $('placeNote');
    note.hidden = !placingItem;
    $('graph').classList.toggle('placing',!!placingItem);
    if (!placingItem) {
      note.innerHTML = '';
      return;
    }
    note.innerHTML = '<span>' + tx(placingItem.kind === 'stage' ? 'tapCardToSetStage' : 'tapCardToAdd',{name:itemLabel(placingItem) || t('untitled')}) + '</span>' +
      '<button type="button" class="btn small" data-place-cancel>' + tx('cancel') + '</button>';
  }

  function startPlacing(payload) {
    app.diagram.stopConnect();
    app.diagramEditing.dismiss();
    placingItem = {kind:payload.kind,id:payload.id};
    app.workspace.closeDrawers();
    renderPlaceNote();
  }

  function cancelPlacing() {
    if (!placingItem) return;
    placingItem = null;
    renderPlaceNote();
  }

  function placeOn(id) {
    const payload = placingItem, node = app.store.nodeById(id);
    cancelPlacing();
    if (payload && node) dropOnNode(node,payload);
  }

  const placing = () => !!placingItem;

  function readPayload(event) {
    try {
      const payload = JSON.parse(event.dataTransfer.getData(dragType));
      return payload && typeof payload.kind === 'string' && typeof payload.id === 'string' ? payload : null;
    } catch {
      return null;
    }
  }

  function startDrag(event,payload,label) {
    event.dataTransfer.setData(dragType,JSON.stringify(payload));
    event.dataTransfer.setData('text/plain',label);
    event.dataTransfer.effectAllowed = 'link';
    document.documentElement.classList.add('dragging-entity');
  }

  let dropCard = null;

  function markDropCard(card) {
    if (dropCard === card) return;
    dropCard?.classList.remove('link-target');
    dropCard = card;
    dropCard?.classList.add('link-target');
  }

  function bindGraphDrop() {
    const graph = $('graph');
    graph.addEventListener('dragover',event => {
      if (!event.dataTransfer.types.includes(dragType)) return;
      const card = event.target.closest('[data-node]');
      markDropCard(card);
      if (!card) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'link';
    });
    graph.addEventListener('dragleave',event => {
      if (!graph.contains(event.relatedTarget)) markDropCard(null);
    });
    graph.addEventListener('drop',event => {
      const card = event.target.closest('[data-node]');
      markDropCard(null);
      const payload = readPayload(event), node = card && app.store.nodeById(card.dataset.node);
      if (!payload || !node) return;
      event.preventDefault();
      dropOnNode(node,payload);
    });
    document.addEventListener('dragend',() => {
      markDropCard(null);
      document.documentElement.classList.remove('dragging-entity');
    });
  }

  function bindEvents() {
    const navigation = $('projectNavigation');
    navigation.addEventListener('click',event => {
      const tab = event.target.closest('[data-side-tab]');
      if (tab) {
        app.session.sideTab = tab.dataset.sideTab;
        render();
        return;
      }
      const item = event.target.closest('[data-cast-kind]');
      if (item) {
        const payload = {kind:item.dataset.castKind,id:item.dataset.castId};
        setFocus(payload.kind,payload.id);
        if (app.platform.touchInput() && app.session.hasMapView() && app.store.chapter() && !app.workspace.mapImageOnly()) startPlacing(payload);
        return;
      }
      if (event.target.closest('[data-cast-action="new-character"]')) app.characters.profileDialog();
    });
    navigation.addEventListener('keydown',event => {
      const tab = event.target.closest('[data-side-tab]');
      if (!tab || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      const index = tabs.indexOf(tab.dataset.sideTab);
      app.session.sideTab = tabs.at((index + (event.key === 'ArrowRight' ? 1 : -1)) % tabs.length);
      render();
      $('sideTab-' + app.session.sideTab).focus();
    });
    navigation.addEventListener('change',event => {
      if (event.target.id !== 'castWorldFilter') return;
      worldFilter = event.target.value;
      render();
      $('castWorldFilter')?.focus();
    });
    navigation.addEventListener('dragstart',event => {
      const item = event.target.closest('[data-cast-kind]');
      if (item) startDrag(event,{kind:item.dataset.castKind,id:item.dataset.castId},item.textContent.trim());
    });
    $('inspector').addEventListener('click',event => {
      if (event.target.closest('[data-focus-open]')) openFocus();
      const add = event.target.closest('[data-focus-add]'), place = event.target.closest('[data-focus-place]');
      const node = add && app.store.nodeById(lastBeat);
      if (node) dropOnNode(node,{kind:add.dataset.focusAdd,id:add.dataset.focusId});
      if (place) startPlacing({kind:place.dataset.focusPlace,id:place.dataset.focusId});
    });
    $('placeNote').addEventListener('click',event => {
      if (event.target.closest('[data-place-cancel]')) cancelPlacing();
    });
    document.addEventListener('keydown',event => {
      if (event.key !== 'Escape' || !placingItem) return;
      event.preventDefault();
      event.stopPropagation();
      cancelPlacing();
    },true);
    bindGraphDrop();
  }

  return {
    bindEvents,
    cancelPlacing,
    dragType,
    focusTitle,
    placeOn,
    placing,
    render,
    renderFocus,
    startDrag,
    startPlacing
  };
})(Enredo);
