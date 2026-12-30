/* All pictures of people. Only the woman in the tiles is real, see photos.md. The others are
from an AI, so their names aren't real either. */

const photos = {
  // Zoomed. position is the middle of the picture in the photo.
  ponytail: { name: "Elena", by: "GPT Image 2.5", published: "2026-12-30", isGenerated: true, position: "50% 10%" },
  angler: { name: "Luka", by: "GPT Image 2.5", published: "2026-12-29", isGenerated: true, file: "angler.png", position: "37.5% 0" },
  // The small ones around them
  grid: { by: "GPT Image 2.5", published: "2026-12-30", isGenerated: true },
  // In the call
  call: { by: "GPT Image 2.5", published: "2026-12-30", isGenerated: true },
  // In front of the page, in faces/photos/
  RBDvZAkpbWc: { by: "Look Studio", published: "2024-04-17", folder: "../faces/photos/" },
};
/* Where the people are in grid.jpg: the column, the row, and the name. Four of them aren't used. */
const grid = {
  x: [3, 260, 517, 774, 1031, 1287],
  y: [4, 260, 521, 773],
  width: 244,
  height: 232,
  people: [
    [0, 0, "Yuna"], [1, 0, "Marco"], [2, 0, "Amara"], [3, 0, "Leo"], [4, 0, "Ingrid"], [5, 0, "Samir"],
    [0, 1, "Walt"], [1, 1, "Fiona"], [2, 1, "Joseph"], [3, 1, "Vera"], [4, 1, "Kenji"], [5, 1, "Hanna"],
    [0, 2, "Maya"], [2, 2, "Layla"], [3, 2, "Nico"], [4, 2, "Clara"], [5, 2, "Hiro"],
    [1, 3, "Emma"], [2, 3, "David"], [5, 3, "Suki"],
  ],
};
