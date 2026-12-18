Enredo.session = {
  atHome: true,
  diagramFullscreen: false,
  charactersOpen: false,
  universeOpen: false,
  managementOpen: false,
  presentation: null,
  navigationCollapsed: false,
  fullscreenNavigationCollapsed: true,
  detailsCollapsed: false,
  navigationDrawer: false,
  detailsDrawer: false,
  diagramScroll: 0,
  viewMode: 'timeline',
  lastMapMode: 'timeline',
  structureStageSelection: null,
  mapNeedsFit: true,
  selection: null,
  focusEntity: null,
  pathFocus: null,
  storyLanes: false,
  readingOpen: false,
  inspectorTab: 'essential',
  sideTab: 'chapters',
  stageStripCollapsed: false,
  connectMode: false,
  source: null,
  positionField(mode = this.viewMode) {
    if (mode === 'whole-story' || mode === 'group') return 'wholeStoryPosition';
    if (mode === 'story-map') return 'storyMapPosition';
    return null;
  },
  isStoryOverview(mode = this.viewMode) { return this.positionField(mode) !== null; },
  isStructureView() { return this.viewMode === 'structure'; },
  hasMapView() { return !this.isStructureView() && !this.charactersOpen && !this.universeOpen && !this.managementOpen && !this.presentation && !this.readingOpen; }
};
