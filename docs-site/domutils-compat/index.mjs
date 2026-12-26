// Stands in for domutils across the docs site (see "overrides" in ../package.json).
// The fixes for GHSA-42h4-gpjh-8xhf and GHSA-67qx-9g9r-35qr exist only in domutils 4, which no longer exports isTag.
// css-select 4 and 5, used by cheerio 1.x and renderkid, still need it.
// Remove this folder and the override once those packages depend on domutils 4.1.0 or later themselves.
export * from 'domutils-v4';
export { isTag } from 'domhandler';
