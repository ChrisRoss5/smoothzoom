/* Who the zoomed person is: the woman in the screenshots, and the fisherman in the tiles
(faces/render.mjs passes his name in the address). See photos/photos.js. */

const versions = (() => {
  const list = { ponytail: "4mUk_DFImbI", angler: "angler" };
  return { photo: list[new URLSearchParams(location.search).get("version") || "ponytail"] };
})();
