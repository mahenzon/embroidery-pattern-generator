import { cropSchema } from "./source-image";
import {
  paletteSettingsSchema,
  readSession,
  readSettings,
  sizeSettingsSchema,
  stitchHeight,
} from "./pattern-state";

// Home and the editor are separate documents. A temporary object URL
// cannot be reopened here, even when its string remains in the session.
export function resumeStep() {
  const image = readSession("patterncraft-original-image");
  if (!image || image.startsWith("blob:")) return null;
  const crop = readSettings("patterncraft-crop", cropSchema);
  if (!crop) return "crop";
  const size = readSettings("patterncraft-size-settings", sizeSettingsSchema);
  if (!size || stitchHeight(size.width, crop) !== size.height) return "size";
  return readSettings("patterncraft-palette-settings", paletteSettingsSchema)
    ? "colors"
    : "size";
}
