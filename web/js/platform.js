Enredo.platform = ((app) => {
  'use strict';

  const { $ } = app.dom;

  const android = window.EnredoAndroid;
  let lastPointer = 'mouse', lastTouchAt = 0;

  // Touch paths replace drag and drop and right-click on Android and on any touch screen.
  const touchInput = () => !!android || lastPointer === 'touch';
  const pointerType = () => lastPointer;
  const recentTouch = () => Date.now() - lastTouchAt < 1200;

  function handleAndroidBack() {
    if (app.diagramEditing.dismiss()) return true;
    if (app.castPanel.placing()) app.castPanel.cancelPlacing();
    else if ($('coverCropDialog').open) app.imageEditor.cancelCoverCrop();
    else if ($('imageViewer').open) $('imageViewer').close();
    else if ($('mediaGallery').open) app.mediaGallery.close();
    else if ($('dialog').open) app.dialogs.closeDialog();
    else if ($('quickSearch').open) app.quickSearch.close();
    else if (document.querySelector('[data-menu][aria-expanded="true"]')) app.workspace.closeMenus();
    else if (app.workspace.drawerOpen()) app.workspace.closeDrawers();
    else if (app.session.connectMode) app.diagramInput.toggleConnect();
    else if (app.session.diagramFullscreen) app.workspace.setDiagramFullscreen(false);
    else if (!app.session.atHome && app.session.charactersOpen) app.characters.goBack();
    else if (!app.session.atHome && app.session.managementOpen) app.workspace.closeProjectManagement();
    else if (!app.session.atHome && app.session.isStructureView()) {
      app.workspace.switchView(app.store.chapter() ? app.session.lastMapMode : 'timeline');
      app.workspace.focusDiagramTab();
    }
    else if (!app.session.atHome) app.workspace.openHome();
    else return false;
    return true;
  }

  function download(file,filename) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = filename;
    document.body.append(link);
    link.click();
    setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); },1000);
  }

  function initialize() {
    document.addEventListener('pointerdown',event => {
      lastPointer = event.pointerType || 'mouse';
      if (lastPointer === 'touch') lastTouchAt = Date.now();
    },true);
    if (!android) return;
    document.documentElement.classList.add('android');
    $('graphHint').dataset.i18n = 'touchGraphHint';
    $('storageLocation').dataset.i18n = 'storedOnDevice';
  }

  return {
    android,
    download,
    handleAndroidBack,
    initialize,
    pointerType,
    recentTouch,
    touchInput
  };
})(Enredo);
