// jsdom does not implement scrollTo, and the scroll lock in Kobalte calls it on unlock,
// which makes jsdom print "Not implemented" for every dialog or select test
window.scrollTo = () => {};

// jsdom has no layout and no ResizeObserver, which the fill of the selected tab needs
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
