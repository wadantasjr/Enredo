Enredo.storyBeats = ((app) => {
  'use strict';

  const { $, icon, esc, option, uid, field, input, bindActions } = app.dom;
  const { tx, t } = app.preferences;

  const inspectorTabs = ['essential','cast','paths','production'];

  function inspectorTabBar(active,counts) {
    return '<div class="inspector-tabs" role="tablist" aria-label="' + tx('nodeDetails') + '">' + inspectorTabs.map(tab =>
      '<button type="button" role="tab" class="inspector-tab' + (tab === active ? ' active' : '') + '" data-inspector-tab="' + tab +
      '" aria-selected="' + (tab === active) + '" tabindex="' + (tab === active ? 0 : -1) + '">' + tx('inspectorTab-' + tab) +
      (counts[tab] != null ? '<span class="count">' + counts[tab] + '</span>' : '') + '</button>').join('') + '</div>';
  }

  function pathItem(p,n,edge,other,editable) {
    const crossChapter = other.chapter !== n.chapter ? ' · ' + p.chapters.find(c => c.id === other.chapter).title : '';
    const label = (edge.label || t('noLabel')) + crossChapter;
    return '<div class="path-item"><button class="path-target" data-target="' + esc(other.id) + '" title="' + esc(other.title + ' · ' + label) + '">' +
      icon('link') + '<span class="clip"><span class="clip">' + esc(other.title) + '</span><small class="clip">' + esc(label) + '</small></span></button>' +
      (editable ? '<button class="icon-btn small" data-edge="' + esc(edge.id) + '" title="' + tx('editConnection') + '" aria-label="' +
        tx('editNamedConnection',{name:other.title}) + '">' + icon('edit') + '</button>' : '') + '</div>';
  }

  // Routes through the beat: the button turns the path lens on or off, and the endings it can reach are listed.
  function routeSection(p,n) {
    const tracing = app.session.pathFocus === n.id;
    const traced = tracing ? app.storyIndex.route(n.id) : null;
    const endings = traced ? (traced.endings.length ? '<div class="path-list">' + traced.endings.map(ending => '<div class="path-item"><button class="path-target" data-target="' +
      esc(ending.id) + '">' + icon('ending') + '<span class="clip">' + esc(ending.title || t('untitled')) + '</span></button></div>').join('') + '</div>' :
      '<p class="hint">' + tx('noEndingReached') + '</p>') : '<p class="hint">' + tx(n.kind === 'ending' ? 'routeHintEnding' : 'routeHint') + '</p>';
    return '<section class="paths"><div class="paths-title"><span>' + tx('routes') + '</span>' + (traced ? '<span class="count">' + traced.endings.length + '</span>' : '') +
      '</div>' + endings + '<button type="button" class="btn path-add' + (tracing ? ' primary' : '') + '" id="traceRoutes" aria-pressed="' + tracing + '">' + icon('route') + ' ' +
      tx(tracing ? 'hideRoutes' : 'showRoutes') + '</button></section>';
  }

  function renderInspector() {
    const p = app.store.project();
    const n = app.store.selectedNode();
    const inspector = $('inspector');
    if (n) app.session.focusEntity = null;
    const focus = !n && app.castPanel.renderFocus();
    const tab = inspectorTabs.includes(app.session.inspectorTab) ? app.session.inspectorTab : 'essential';
    const key = n ? n.id + ':' + tab : focus ? 'focus' : '';
    if (inspector.dataset.inspectedBeat !== key) inspector.scrollTop = 0;
    inspector.dataset.inspectedBeat = key;
    $('inspectorTitle').innerHTML = icon(n ? 'panel' : focus ? 'people' : 'book') + ' ' +
      (n ? tx('nodeDetails') : focus ? esc(app.castPanel.focusTitle()) : tx('navigation'));
    $('clearSelection').hidden = !n && !focus;
    if (focus) {
      inspector.innerHTML = focus;
      return;
    }
    if (!n) {
      const items = app.session.isStoryOverview() ? '<div class="overview-chapters">' +
        p.chapters.map((c,i) => app.workspace.chapterButton(c,i,false)).join('') + '</div>' : '';
      inspector.innerHTML = '<p class="hint">' + tx('selectNodeHint') + '</p>' + items;
      return;
    }
    const outgoing = p.edges.filter(e => e.from === n.id);
    const incoming = p.edges.filter(e => e.to === n.id);
    const worldCount = (p.worldEntries ?? []).filter(entry => entry.references.some(reference => reference.kind === 'node' && reference.id === n.id)).length;
    const counts = {cast:app.characterData.participantsOf(n).length + worldCount,paths:outgoing.length + incoming.length,
      production:p.tasks.filter(task => task.beatId === n.id).length};
    let body = '';
    if (tab === 'essential') {
      body = '<div class="fields"><label class="field"><span>' + tx('title') + '</span><input id="nodeTitle" maxlength="120" value="' + esc(n.title) + '"></label>' +
        '<label class="field"><span>' + tx('nodeType') + '</span><select id="nodeKind">' + kindOptions(n.kind) + '</select></label>' +
        '<div class="field" role="group" aria-labelledby="nodeStatusLabel"><span id="nodeStatusLabel">' + tx('beatStatus') + '</span><div class="status-choices">' +
        app.beatData.statuses.map(status => '<button type="button" class="status-choice' + (status === (n.status ?? 'idea') ? ' active' : '') +
          '" data-node-status="' + status + '" aria-pressed="' + (status === (n.status ?? 'idea')) + '"><span class="node-status" data-status="' + status +
          '" aria-hidden="true"></span>' + tx('status-' + status) + '</button>').join('') + '</div></div>' +
        app.structure.narrativeStageField(n,p) +
        '<label class="field"><span>' + tx('notes') + '</span><textarea id="nodeNotes" placeholder="' + tx('notesHint') + '" rows="4">' +
        esc(n.notes[0] === '\n' ? '\n' + n.notes : n.notes) + '</textarea></label>' +
        '<div class="field" role="group" aria-label="' + tx('nodeImage') + '"><span>' + tx('nodeImage') + '</span>' +
        (n.image ? '<img class="node-image-preview" src="' + esc(n.image) + '" alt="' + tx('nodeImagePreview') + '">' : '') +
        '<div class="node-image-actions">' + (n.image ? '<button type="button" class="btn" id="viewNodeImage">' +
          icon('expand') + ' ' + tx(n.originalImageId ? 'viewOriginalImage' : 'viewSavedImage') + '</button>' : '') +
        '<button type="button" class="btn" id="chooseNodeImage">' + icon('upload') + ' ' +
        tx(n.image ? 'replaceNodeImage' : 'addNodeImage') + '</button>' +
        (n.image ? '<button type="button" class="btn" id="removeNodeImage">' + icon('trash') + ' ' + tx('removeNodeImage') + '</button>' : '') +
        app.mediaGallery.launcher('beat',n) +
        '</div></div></div>' +
        '<div class="node-actions"><button class="btn ghost" id="duplicate">' + icon('copy') + ' ' + tx('duplicate') + '</button>' +
        '<button class="btn ghost remove" id="removeNode">' + icon('trash') + ' ' + tx('delete') + '</button></div>';
    } else if (tab === 'cast') {
      const places = app.beatData.locationEntries(p);
      body = '<div class="field node-location-field"><label for="nodeLocation">' + tx('mainLocation') + '</label>' +
        '<select id="nodeLocation"' + (places.length ? '' : ' disabled aria-describedby="nodeLocationHint"') + '>' +
        option('',t('noLocation'),!n.locationId) + places.map(entry => option(entry.id,entry.name.trim() || t('untitled'),entry.id === n.locationId)).join('') +
        '</select>' + (places.length ? '' : '<p class="hint" id="nodeLocationHint">' + tx('noLocationsHint') + '</p>') + '</div>' +
        app.characters.renderNodeParticipants(n,p) + app.universe.renderNodeReferences(n,p);
    } else if (tab === 'paths') {
      const out = outgoing.map(e => pathItem(p,n,e,app.store.nodeById(e.to),true)).join('');
      const into = incoming.map(e => pathItem(p,n,e,app.store.nodeById(e.from),true)).join('');
      body = '<section class="paths inspector-first"><div class="paths-title"><span>' + tx('outgoingPaths') + '</span><span class="count">' + outgoing.length +
        '</span></div><div class="path-list">' + (out || '<p class="hint">' + tx('noPaths') + '</p>') +
        '</div><button class="btn path-add" id="addPath">' + icon('plus') + ' ' + tx('addPath') + '</button></section>' +
        '<section class="paths"><div class="paths-title"><span>' + tx('incomingPaths') + '</span><span class="count">' + incoming.length +
        '</span></div><div class="path-list">' + (into || '<p class="hint">' + tx('noIncoming') + '</p>') + '</div></section>' + routeSection(p,n);
    } else {
      body = app.projectManagement.renderBeatTasks(n,p);
    }
    inspector.innerHTML = inspectorTabBar(tab,counts) + '<div class="inspector-pane" role="tabpanel">' + body + '</div>';
  }

  function selectInspectorTab(tab,focus = false) {
    app.session.inspectorTab = tab;
    renderInspector();
    if (focus) $('inspector').querySelector('[data-inspector-tab="' + tab + '"]')?.focus();
  }

  function kindOptions(active) {
    return app.storyData.kinds.map(value => option(value,t(value),value === active)).join('');
  }

  function openSpot(chapterId,x,y,height,position) {
    const nodes = app.store.project().nodes.filter(n => n.chapter === chapterId && Math.abs(position(n).x - x) < app.diagram.W + 15);
    while (nodes.some(n => {
      const top = position(n).y;
      return y < top + app.diagram.layoutNodeHeight(n) + 23 && top < y + height + 23;
    })) y += height + 28;
    return {x:Math.round(x),y:Math.round(y)};
  }

  function appendNode({chapterId,title,kind,origin = null,copy = false,at = null}) {
    const graph = $('graph');
    const image = copy ? origin.image : undefined;
    const height = copy ? app.diagram.layoutNodeHeight(origin) : app.diagram.H;
    function placement(field) {
      // An inline edit places the beat exactly where it was drawn in the current view.
      if (at && (at.field ?? null) === (field ?? null)) return {x:Math.round(at.x),y:Math.round(at.y)};
      const position = node => field ? node[field] : node;
      let x = 0, y = 0;
      if (origin?.chapter === chapterId) {
        const start = position(origin);
        x = start.x + (copy ? 24 : app.diagram.W + 64);
        y = start.y + (copy ? height + 28 : 0);
      } else if (!field && app.session.viewMode === 'timeline' && chapterId === app.store.chapter()?.id && app.diagram.scene.nodes.length) {
        const {positionScale} = app.diagram.scene;
        x = ((graph.clientWidth/2 - app.diagram.view.x)/app.diagram.view.zoom - app.diagram.W/2)/positionScale.x;
        y = ((graph.clientHeight/2 - app.diagram.view.y)/app.diagram.view.zoom - height/2)/positionScale.y;
      }
      return openSpot(chapterId,x,y,height,position);
    }
    const n = {id:uid(),chapter:chapterId,kind,title,notes:copy ? origin.notes : '',status:copy ? origin.status ?? 'idea' : 'idea',...placement(),
      wholeStoryPosition:placement('wholeStoryPosition'),storyMapPosition:placement('storyMapPosition'),
      narrativeStage:copy && origin.narrativeStage ? {...origin.narrativeStage} : null,
      participants:copy ? app.characterData.participantsOf(origin).map(person => ({...person})) : [],
      ...(copy && origin.focalCharacterId ? {focalCharacterId:origin.focalCharacterId} : {}),
      ...(copy && origin.galleryImages?.length ? {galleryImages:origin.galleryImages.map(image => ({...image}))} : {}),
      ...(copy && origin.galleryDocuments?.length ? {galleryDocuments:origin.galleryDocuments.map(document => ({...document}))} : {}),
      ...(image ? {image,...(origin.originalImageId ? {originalImageId:origin.originalImageId} : {})} : {})};
    app.store.project().nodes.push(n);
    return n;
  }

  function addNodeDialog() {
    const chapterId = app.store.selectedNode()?.chapter ?? app.store.chapter()?.id;
    if (chapterId === undefined || app.session.isStructureView()) return;
    app.dialogs.showDialog({title:t('addNode'),body:'<div class="fields">' +
      field(t('title'),input('title','',t('nodeExample'),true)) +
      field(t('nodeType'),'<select name="kind">' + kindOptions('scene') + '</select>') +
      (app.session.isStoryOverview() ? field(t('chapter'),'<select name="chapter">' + app.paths.chapterOptions(chapterId) + '</select>') : '') +
      '</div>',submitKey:'add',onSubmit:data => {
        const title = data.get('title').trim();
        if (!title) return;
        app.dialogs.closeDialog();
        const wasEmpty = !app.diagram.scene.nodes.length;
        app.store.edit(() => {
          const targetChapter = data.get('chapter') ?? chapterId;
          app.session.selection = appendNode({chapterId:targetChapter,title,kind:data.get('kind')}).id;
          app.mapGrouping.expandChapter(app.store.project(),targetChapter);
          app.diagram.stopConnect();
        },{fit:wasEmpty});
        app.diagram.reveal(app.session.selection);
      }});
  }

  function removeSelected() {
    const n = app.store.selectedNode(), p = app.store.project();
    if (!n) return;
    app.dialogs.confirmation(t('confirmNode'),t('confirmNodeMessage',{name:n.title || t('untitled')}),() => {
      app.store.edit(() => {
        const removedEdges = p.edges.filter(edge => edge.from === n.id || edge.to === n.id);
        const removed = new Set([n.id]);
        app.characterData.detachSituations(p,removed);
        app.projectManagementData.detachBeats(p,removed);
        for (const edge of removedEdges) app.characterData.detachConnection(p,edge.id,{unlinkRoute:true});
        p.nodes = p.nodes.filter(item => item.id !== n.id);
        p.edges = p.edges.filter(edge => edge.from !== n.id && edge.to !== n.id);
        app.session.selection = null;
        app.diagram.stopConnect();
      });
    });
  }

  function duplicateSelected() {
    const n = app.store.selectedNode();
    if (!n) return;
    let copy;
    if (app.store.edit(() => {
      copy = appendNode({chapterId:n.chapter,title:n.title + t('copySuffix'),kind:n.kind,origin:n,copy:true});
    },{saveError:n.image ? 'projectSaveFailed' : undefined,afterSave:() => { app.session.selection = copy.id; }})) app.diagram.reveal(app.session.selection);
  }

  function updateText(event) {
    const element = event.target;
    const node = app.store.selectedNode();
    if (!node || (element.id !== 'nodeTitle' && element.id !== 'nodeNotes')) return;
    const key = element.id === 'nodeTitle' ? 'title' : 'notes';
    if (node[key] === element.value) return;
    if (!element.dataset.edited) {
      app.store.remember(app.characterData.captureHistory(app.store.state));
      element.dataset.edited = 'true';
    }
    node[key] = element.value;
    app.store.save();
    if (key === 'title') {
      app.diagram.rebuildScene();
      app.diagram.renderCards();
    }
  }

  function bindEvents() {
    bindActions({addNode:addNodeDialog,emptyAdd:addNodeDialog,addNodeFullscreen:addNodeDialog});
    const inspector = $('inspector');
    inspector.addEventListener('input',updateText);
    inspector.addEventListener('focusout',event => { delete event.target.dataset.edited; });
    inspector.addEventListener('change',event => {
      const node = app.store.selectedNode();
      if (node && event.target.id === 'nodeLocation') {
        app.store.edit(() => { app.beatData.setLocation(app.store.project(),node,event.target.value || null); });
        $('nodeLocation')?.focus();
      }
      if (node && event.target.id === 'nodeKind') {
        app.store.edit(() => { node.kind = event.target.value; });
        $('nodeKind').focus();
      }
    });
    inspector.addEventListener('keydown',event => {
      const tabButton = event.target.closest?.('[data-inspector-tab]');
      if (tabButton && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        const index = inspectorTabs.indexOf(tabButton.dataset.inspectorTab);
        selectInspectorTab(inspectorTabs.at((index + (event.key === 'ArrowRight' ? 1 : -1)) % inspectorTabs.length),true);
        return;
      }
      if (event.key === 'Enter' && event.target.id === 'nodeTitle') {
        event.preventDefault();
        event.target.blur();
      }
    });
    inspector.addEventListener('click',event => {
      const button = event.target.closest('button');
      if (button?.dataset.inspectorTab) selectInspectorTab(button.dataset.inspectorTab);
      const statusNode = app.store.selectedNode();
      if (button?.dataset.nodeStatus && statusNode && statusNode.status !== button.dataset.nodeStatus) {
        app.store.edit(() => { statusNode.status = button.dataset.nodeStatus; });
        $('inspector').querySelector('[data-node-status="' + statusNode.status + '"]')?.focus();
      }
      if (button?.id === 'traceRoutes' && statusNode) app.storyLens.trace(statusNode.id);
      if (button?.id === 'duplicate') duplicateSelected();
      if (button?.id === 'removeNode') removeSelected();
    });
  }

  return {
    addNodeDialog,
    appendNode,
    bindEvents,
    duplicateSelected,
    kindOptions,
    removeSelected,
    renderInspector
  };
})(Enredo);
