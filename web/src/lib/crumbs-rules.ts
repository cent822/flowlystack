// The one rule of the breadcrumb that has no real page to fail on, with no React in it (node checks it: tests/crumbs-pure.mjs).

/** A name that arrives late belongs to the page it was asked for: `path` (an address without its query) must still be the address in `hash`. */
export const isCurrent = (path: string, hash: string) => path === (hash.includes("?") ? hash.slice(0, hash.indexOf("?")) : hash);
