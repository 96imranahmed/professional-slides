// Media primitives: a sample image read from assets/ on first use, a bitmap's
// dimensions, the media node every embedded picture is drawn as (fitted or
// cropped to its frame) - and a place's outline, where a compared place's
// mark is its outline rather than a file - a logo's frame inside its slot,
// and a flag's: its frame, its hairline and the slot it keeps before its file
// arrives. The media components are registry-media.mjs's.
import { readFileSync } from "node:fs";
import { primitive, rectPrimitive, shapePrimitive, token } from "./core.mjs";
import { readJsonSync } from "./cli.mjs";

// The component samples' images, read and encoded when a sample is first
// drawn: a deck that shows no sample never reads them.
const encoded = new Map();
const pngUri = (file) => {
  if (!encoded.has(file)) encoded.set(file, `data:image/png;base64,${readFileSync(new URL(`../assets/${file}`, import.meta.url)).toString("base64")}`);
  return encoded.get(file);
};
/** A sample image: `dataUri` read from assets/`file` on first use, then `fields`. */
export const sampleImage = (file, fields) => Object.assign({ get dataUri() { return pngUri(file); } }, fields);

/** The size and treatment of each Simple Icons mark (assets/simple-icons/treatments.json). */
export const WORDMARK_RECORDS = Object.freeze(readJsonSync(new URL("../assets/simple-icons/treatments.json", import.meta.url)));

export const MEDIA_SAMPLE = Object.freeze(sampleImage("lucide/briefcase-business.png", {
  alt: "Briefcase",
  authorization: "Lucide ISC license; assets/lucide/LICENSE",
  sourceUrl:
    "https://github.com/lucide-icons/lucide/blob/main/icons/briefcase-business.svg",
  width: 192,
  height: 192,
}));

export function bitmapDimensions(dataUri) {
  const match = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUri || "");
  if (!match) throw new Error("Media requires embedded PNG/JPEG");
  const bytes = Buffer.from(match[2], "base64");
  if (match[1] === "png") {
    if (bytes.length < 33 || bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" || bytes.readUInt32BE(8) !== 13 || bytes.toString("ascii", 12, 16) !== "IHDR") throw new Error("Invalid PNG header");
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    if (!width || !height) throw new Error("Invalid PNG dimensions");
    return { width, height };
  }
  if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8) throw new Error("Invalid JPEG header");
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset++] !== 0xff) throw new Error("Invalid JPEG marker");
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > bytes.length) break;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) throw new Error("Truncated JPEG segment");
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) {
      if (length < 8) throw new Error("Invalid JPEG frame");
      const height = bytes.readUInt16BE(offset + 3), width = bytes.readUInt16BE(offset + 5);
      if (!width || !height) throw new Error("Invalid JPEG dimensions");
      return { width, height };
    }
    offset += length;
  }
  throw new Error("JPEG has no dimensions frame");
}

/**
 * Whether a mark can be drawn: an embedded picture (a logo's or a
 * photograph's file, read in), or a place's outline read from the geography
 * data (compose-pictures.mjs resolveMediaRefs, maps.mjs placeOutline). A mark
 * planned and not yet fetched - `{ alt }`, `{ alt, search }` - cannot.
 */
export const markDrawable = (media) => Boolean(media && typeof media === "object" && (media.dataUri || Array.isArray(media.outline?.paths)));

/**
 * A place's outline in its slot, as a mark: its paths filled in the deck's
 * primary colour, the box fitted to the outline's own aspect inside `frame`
 * as a logo's is, so a mark's slot reads one outline as it reads one logo.
 */
function outlineNode({ id, frame, props, role }) {
  const { paths, geography, regions } = props.outline;
  if (!paths.length || !props.alt?.trim()) throw new Error("An outline mark requires its paths and alt text");
  const aspect = props.width > 0 && props.height > 0 ? props.width / props.height : 1;
  const width = Math.min(frame.width, frame.height * aspect), height = width / aspect;
  return shapePrimitive({ id, role, geometry: "customPolygon",
    frame: { x: frame.x + (frame.width - width) / 2, y: frame.y + (frame.height - height) / 2, width, height },
    style: { fill: token("color.componentPrimary"), stroke: "none", lineWidth: token("line.hairline") },
    data: { paths, alt: props.alt, mark: "outline", ...(props.player ? { player: props.player } : {}), geography, regions, ...(props.authorization ? { source: props.authorization } : {}) } });
}

export function mediaNode({ id, frame, props, role = "image", fit = "contain" }) {
  // A place's mark is its outline, drawn as a shape in the slot a logo would take.
  if (Array.isArray(props?.outline?.paths)) return outlineNode({ id, frame, props, role });
  if (
    !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(
      props?.dataUri || "",
    ) ||
    !props.alt?.trim() ||
    !props.authorization?.trim()
  )
    throw new Error(
      "Media requires embedded PNG/JPEG, alt text and authorization",
    );
  if (
    !(props.width > 0 && props.height > 0) ||
    !Number.isFinite(props.width + props.height)
  )
    throw new Error("Media requires positive intrinsic width and height");
  const intrinsic = bitmapDimensions(props.dataUri);
  if (props.width !== intrinsic.width || props.height !== intrinsic.height)
    throw new Error("Media intrinsic dimensions do not match the bitmap header");
  if (fit === "cover") {
    // Fill the frame and crop the overflow evenly from both sides (a photo
    // panel or full-bleed cover); the crop fractions travel with the node.
    const scale = Math.max(frame.width / props.width, frame.height / props.height);
    const w = props.width * scale, h = props.height * scale;
    const cropX = Math.max(0, (w - frame.width) / w / 2), cropY = Math.max(0, (h - frame.height) / h / 2);
    return primitive({ type: "image", id, role, frame: { ...frame }, data: { ...props, circular: false, fit: "cover", crop: { left: cropX, right: cropX, top: cropY, bottom: cropY } } });
  }
  const scale = Math.min(
    frame.width / props.width,
    frame.height / props.height,
  );
  const width = props.width * scale,
    height = props.height * scale;
  return primitive({
    type: "image",
    id,
    role,
    frame: {
      x: frame.x + (frame.width - width) / 2,
      y: frame.y + (frame.height - height) / 2,
      width,
      height,
    },
    // A flag carries a hairline round it, drawn as the picture's own outline:
    // Japan's or Poland's white field on a white page has no edge otherwise.
    ...(isFlag(props) ? { style: flagEdge() } : {}),
    data: { ...props, circular: false },
  });
}

// A flag's edge: the outline of its picture, and the stroke of its placeholder.
const flagEdge = () => ({ stroke: token("color.rule"), lineWidth: token("line.hairline") });

/** Whether a mark is a flag: a picture the compile planned from a country's name (flags.mjs). */
export const isFlag = (media) => Boolean(media && typeof media === "object" && media.flag !== undefined);

/** The proportions a flag is planned at before its file is read: the commonest, 2:3. */
export const FLAG_ASPECT = 1.5;

/**
 * A flag's frame inside its slot: the slot's height (or `most`, if less) at
 * the flag's own proportions, narrowed where a long flag would overrun the
 * slot's width. Flags down a column share a height, as a reader runs down
 * them, where logos share an area (logoFrame): Switzerland's square flag and
 * Qatar's long one stand level, each as wide as it is drawn.
 */
export function flagFrame(box, width, height, { most = box.height, align = "center" } = {}) {
  const aspect = width > 0 && height > 0 ? width / height : FLAG_ASPECT;
  let h = Math.min(box.height, most), w = h * aspect;
  if (w > box.width) { w = box.width; h = w / aspect; }
  const x = align === "right" ? box.x + box.width - w : align === "left" ? box.x : box.x + (box.width - w) / 2;
  return { x, y: box.y + (box.height - h) / 2, width: w, height: h };
}

/**
 * The slot a planned flag keeps until its file is on disk: an empty frame at
 * a flag's proportions in the muted surface, with the flag's hairline, which
 * UNSOURCED_PICTURE counts as a picture nobody supplied.
 */
export function flagPlaceholder({ id, frame, role, data = {} }) {
  return rectPrimitive({ id, role, frame, style: { fill: token("color.surfaceMuted"), ...flagEdge(), radius: token("radius.none") }, data });
}

/**
 * A logo's frame inside its slot, sized to a common visual area rather than
 * fitted to the box. Fitted, a wide wordmark fills its 64px slot while a
 * square mark shrinks to the slot's height, a third of the ink; logo walls
 * equalise area instead. `area` is the ink each logo gets; the result keeps
 * the logo's aspect, stays inside the box, and sits against `align`.
 */
export function logoFrame(box, width, height, { area = box.width * box.height * 0.6, align = "center" } = {}) {
  const aspect = width > 0 && height > 0 ? width / height : box.width / box.height;
  let w = Math.sqrt(area * aspect), h = Math.sqrt(area / aspect);
  const shrink = Math.min(1, box.width / w, box.height / h);
  w *= shrink; h *= shrink;
  const x = align === "right" ? box.x + box.width - w : align === "left" ? box.x : box.x + (box.width - w) / 2;
  return { x, y: box.y + (box.height - h) / 2, width: w, height: h };
}
