Enredo.diagramInput = ((app) => {
  'use strict';

  const { $, bindActions } = app.dom;

  function toggleConnect() {
    if (app.session.isStructureView() || $('connect').disabled) return;
    if (app.session.connectMode) app.diagram.stopConnect();
    else {
      app.session.connectMode = true;
      app.session.source = app.diagram.scene.byId.has(app.session.selection) ? app.session.selection : null;
    }
    app.diagram.renderMode();
    app.diagram.renderCards();
  }

  function activateCard(id,keyboard) {
    if (!app.session.connectMode) {
      app.workspace.inspect(id,keyboard);
      if (keyboard) app.diagram.cardFor(id)?.focus({preventScroll:true});
      return;
    }
    if (!app.session.source || app.session.source === id) {
      app.session.source = id;
      app.diagram.renderMode();
      app.diagram.renderCards();
      if (keyboard) app.diagram.cardFor(id)?.focus({preventScroll:true});
      return;
    }
    const from = app.store.nodeById(app.session.source), to = app.store.nodeById(id);
    app.diagram.stopConnect();
    app.diagram.renderCards();
    app.paths.editPath(from,null,to);
  }

  function setupGraph() {
    const graph = $('graph');
    const touches = new Map();
    let drag = null, pinch = null, suppressClick = false, linkPointer = null;
    // A finger held still opens the context menu; taps close together act as a double click.
    let longPress = null, lastTap = null;

    function cancelLongPress() {
      if (!longPress) return;
      clearTimeout(longPress.timer);
      longPress = null;
    }

    function startLongPress(event) {
      cancelLongPress();
      const press = {pointer:event.pointerId,x:event.clientX,y:event.clientY,target:event.target};
      press.timer = setTimeout(() => {
        if (longPress !== press) return;
        longPress = null;
        if (touches.size !== 1 || drag?.pointer !== press.pointer || drag.started) return;
        if (!app.diagramEditing.contextMenuAt(press.target,press.x,press.y)) return;
        // The menu takes over the gesture: no card move, no pan and no click after the finger lifts.
        drag = null;
        graph.classList.remove('panning');
        suppressClick = true;
        navigator.vibrate?.(12);
      },500);
      longPress = press;
    }

    // Detects the second tap of a touch double tap; the browser may report it as two single clicks.
    function touchDoubleTap(event,key) {
      if (app.platform.pointerType() !== 'touch' || event.detail === 0) return false;
      const now = Date.now();
      const double = !!lastTap && lastTap.key === key && now - lastTap.time < 400 &&
        Math.hypot(event.clientX - lastTap.x,event.clientY - lastTap.y) < 30;
      lastTap = double ? null : {key,time:now,x:event.clientX,y:event.clientY};
      return double;
    }

    function touchSpan() {
      const [first,second] = touches.values();
      const rect = graph.getBoundingClientRect();
      return {x:(first.x + second.x)/2 - rect.left,y:(first.y + second.y)/2 - rect.top,
        distance:Math.max(1,Math.hypot(first.x - second.x,first.y - second.y))};
    }

    function finishDrag(cancelled) {
      const previous = drag;
      drag = null;
      graph.classList.remove('panning');
      if (!previous?.item || !previous.started || previous.scene !== app.diagram.scene) return;
      const {item,section,position} = previous;
      if (cancelled) {
        app.session.selection = previous.selection;
        app.workspace.render();
        return;
      }
      if (position.x === previous.x && position.y === previous.y) return;
      const saved = app.store.edit(() => {
        if (previous.field) item.record[previous.field] = position;
        else Object.assign(item.record,position);
      },{saveError:'projectSaveFailed'});
      if (saved && previous.field) {
        const next = section ? app.diagram.sectionFor(item.type,item.id) : app.diagram.scene.byId.get(item.id);
        app.diagram.keepPosition(item,next);
        if (section) app.diagram.sectionButton(item.type,item.id)?.focus({preventScroll:true});
      }
    }

    graph.addEventListener('pointerdown',event => {
      const touch = event.pointerType === 'touch';
      if (event.button !== 0 && event.button !== 1) return;
      if ((!touch && touches.size) || (drag?.started && !touches.size)) return;
      if (!touches.size) suppressClick = false;
      const target = event.target;
      const control = target.closest('.graph-controls,.minimap,.empty-canvas,.inline-editor,.diagram-context-menu,.note-editor-actions,.place-note,.details-peek');
      if (touch) {
        if (control && !touches.size) return;
        touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
        if (touches.size >= 2) {
          // A second finger turns the gesture into a map zoom, discarding any partial card move.
          cancelLongPress();
          if (drag) finishDrag(true);
          pinch = touchSpan();
          suppressClick = true;
          graph.classList.add('panning');
          for (const pointer of touches.keys()) graph.setPointerCapture(pointer);
          return;
        }
      }
      if (control || (!touch && target.closest('[data-edge]'))) return;
      const port = target.closest('[data-node] .port.out');
      if (port && !app.session.connectMode && event.button === 0 && !drag &&
          app.diagramEditing.startLink(port.closest('[data-node]').dataset.node,event.clientX,event.clientY)) {
        // Dragging from the output port draws a new connection instead of moving the card.
        linkPointer = event.pointerId;
        suppressClick = true;
        graph.setPointerCapture(event.pointerId);
        event.preventDefault();
        return;
      }
      const button = target.closest('[data-node],[data-map-section],[data-note]');
      const section = button?.dataset.mapSection, note = button?.dataset.note;
      if (!touch && button && app.session.connectMode && event.button !== 1) return;
      const scene = app.diagram.scene;
      let item;
      if (button && !app.session.connectMode && event.button !== 1 && !app.diagram.lanesActive()) {
        item = section ? app.diagram.sectionFor(section,button.dataset.mapId) :
          note ? scene.notesById.get(note) : scene.byId.get(button.dataset.node);
      }
      const {x,y} = item?.position ?? app.diagram.view;
      drag = {pointer:event.pointerId,startX:event.clientX,startY:event.clientY,item,button,section,note,scene,
        field:app.session.positionField(),x,y,started:false};
      if (item) button.setPointerCapture(event.pointerId);
      if (event.button === 1) event.preventDefault();
      if (touch && !app.session.connectMode) startLongPress(event);
    });

    graph.addEventListener('pointermove',event => {
      if (linkPointer === event.pointerId) {
        app.diagramEditing.moveLink(event.clientX,event.clientY);
        return;
      }
      if (touches.has(event.pointerId)) {
        touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
        if (pinch) {
          const next = touchSpan();
          app.diagram.zoomAt(next.distance/pinch.distance,next.x,next.y,pinch.x,pinch.y);
          pinch = next;
          return;
        }
      }
      if (drag?.pointer !== event.pointerId) return;
      if (event.pointerType !== 'touch' && event.buttons === 0) {
        finishDrag(true);
        return;
      }
      if (drag.item && drag.scene !== app.diagram.scene) {
        finishDrag(true);
        return;
      }
      const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
      // A finger wobbles more than a mouse, so touch needs a longer move before a drag starts.
      if (!drag.started && Math.hypot(dx,dy) < (event.pointerType === 'touch' ? 10 : 4)) return;
      if (!drag.started) {
        cancelLongPress();
        drag.started = true;
        suppressClick = true;
        if (!drag.item) graph.setPointerCapture(event.pointerId);
        graph.classList.add('panning');
        if (drag.item) {
          // Cards are moved in place, so the next render must rebuild them.
          app.diagram.invalidateCards();
          drag.parts = app.diagram.dragParts(drag.item,drag.button);
          drag.selection = app.session.selection;
          if (!drag.section && !drag.note) {
            const previousCard = drag.selection && app.diagram.cardFor(drag.selection);
            if (previousCard && previousCard !== drag.button) {
              previousCard.classList.remove('selected');
              previousCard.setAttribute('aria-pressed','false');
            }
            // Keep the pointer target in the DOM throughout the drag.
            drag.button.classList.add('selected');
            drag.button.setAttribute('aria-pressed','true');
            app.session.selection = drag.item.id;
            app.storyBeats.renderInspector();
          }
        }
      }
      if (drag.item) {
        const {positionScale:scale} = drag.item;
        const zoom = app.diagram.view.zoom;
        drag.position = {x:Math.round(drag.x + dx/(zoom * scale.x)),y:Math.round(drag.y + dy/(zoom * scale.y))};
        const offsetX = (drag.position.x - drag.x) * scale.x, offsetY = (drag.position.y - drag.y) * scale.y;
        for (const {part,element,x,y} of drag.parts) {
          part.x = x + offsetX;
          part.y = y + offsetY;
          element.style.left = part.x + 'px';
          element.style.top = part.y + 'px';
        }
        app.diagram.renderWires();
        app.diagram.renderMinimap();
      } else {
        app.diagram.view.x = drag.x + dx;
        app.diagram.view.y = drag.y + dy;
        app.diagram.updateView();
      }
    });

    function finish(event,cancelled = false) {
      if (longPress?.pointer === event.pointerId) cancelLongPress();
      if (linkPointer === event.pointerId) {
        touches.delete(event.pointerId);
        linkPointer = null;
        app.diagramEditing.endLink(event.clientX,event.clientY,cancelled);
        return;
      }
      if (touches.delete(event.pointerId) && pinch) {
        pinch = touches.size >= 2 ? touchSpan() : null;
        if (touches.size === 1) {
          const [[pointer,point]] = touches;
          drag = {pointer,startX:point.x,startY:point.y,x:app.diagram.view.x,y:app.diagram.view.y,started:true};
        }
      } else if (drag?.pointer === event.pointerId) {
        finishDrag(cancelled);
      }
    }
    graph.addEventListener('pointerup',finish);
    graph.addEventListener('pointercancel',event => finish(event,true));
    graph.addEventListener('lostpointercapture',event => {
      if (event.target === graph || (drag?.item && event.target === drag.button)) finish(event,true);
    });
    graph.addEventListener('dragstart',event => {
      if (event.target.closest('[data-node],[data-map-section],[data-note]')) event.preventDefault();
    });
    graph.addEventListener('click',event => {
      if (suppressClick && event.detail > 0) return;
      const card = event.target.closest('[data-node]');
      const edge = event.target.closest('[data-edge]');
      const note = event.target.closest('[data-note]');
      if (app.castPanel.placing()) {
        // While placing a side panel item, a card receives it and the background cancels.
        if (card) app.castPanel.placeOn(card.dataset.node);
        else if (event.target === graph) app.castPanel.cancelPlacing();
        return;
      }
      const key = card ? 'node:' + card.dataset.node : note ? 'note:' + note.dataset.note : event.target === graph ? 'graph' : '';
      const double = event.detail === 2 || (!!key && touchDoubleTap(event,key));
      if (note) {
        if (double && !app.session.connectMode) app.diagramEditing.editNote(note.dataset.note);
        return;
      }
      const section = event.target.closest('[data-map-section]');
      if (section) app.mapGrouping.toggle(section.dataset.mapSection,section.dataset.mapId);
      else if (card && double && !app.session.connectMode) app.diagramEditing.editTitle(card.dataset.node);
      else if (card) activateCard(card.dataset.node,event.detail === 0);
      else if (edge && !app.session.connectMode) {
        if (edge.classList.contains('wire-label')) app.diagramEditing.editEdgeLabel(edge.dataset.edge);
        else app.paths.edgeDialog(edge.dataset.edge);
      }
      else if (event.target === graph && double && !app.session.connectMode) app.diagramEditing.composeAt(event.clientX,event.clientY);
      else if (event.target === graph && app.session.selection && !app.session.connectMode && !app.workspace.mapImageOnly()) {
        app.session.selection = null;
        app.workspace.render();
      }
    });
    graph.addEventListener('wheel',event => {
      if (event.target.closest('.graph-controls')) return;
      if (event.target.closest('.diagram-context-menu, .inline-editor, .lens-bar')) return;
      event.preventDefault();
      const scale = event.deltaMode === 1 ? 16 : 1;
      if (event.shiftKey && !event.ctrlKey && !event.metaKey) {
        // Shift + wheel pans; a plain vertical wheel moves sideways.
        app.diagram.view.x -= (event.deltaX || event.deltaY)*scale;
        if (event.deltaX) app.diagram.view.y -= event.deltaY*scale;
        app.diagram.updateView();
        return;
      }
      // The wheel (and Ctrl/Meta + wheel, also trackpad pinch) zooms at the cursor.
      const rect = graph.getBoundingClientRect();
      app.diagram.zoomAt(Math.exp(-event.deltaY*scale*.003),event.clientX-rect.left,event.clientY-rect.top);
    },{passive:false});
    graph.addEventListener('keydown',event => {
      if (event.target !== graph || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'ArrowLeft') app.diagram.view.x += 45;
      if (event.key === 'ArrowRight') app.diagram.view.x -= 45;
      if (event.key === 'ArrowUp') app.diagram.view.y += 45;
      if (event.key === 'ArrowDown') app.diagram.view.y -= 45;
      app.diagram.updateView();
    });
  }

  function bindEvents() {
    bindActions({connect:toggleConnect,layout:app.diagramLayout.autoLayout,zoomIn:() => app.diagram.zoomAt(1.22),zoomOut:() => app.diagram.zoomAt(1/1.22),fit:app.diagram.fitMap});
    setupGraph();
  }

  return {
    bindEvents,
    toggleConnect
  };
})(Enredo);
