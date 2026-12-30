import { Zip, ZipDeflate } from "fflate";
import type { Chart } from "./chart";
import { notoLicense } from "./noto-license";

const utf8 = new TextEncoder();
const declaration = '<?xml version="1.0" encoding="utf-8"?>\n';
const hex = (value: number, digits = 6) =>
  value.toString(16).padStart(digits, "0");

function escapeAttribute(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function calculator({ threads }: Chart) {
  const params = threads.map(
    ({ code, count }) =>
      `<param colorPalette="DMC" colorId="${escapeAttribute(code)}" full="${count}" half="0" quarter="0" half_cross_stitch="0" petit="0" french="0" beads="0" back_inch="0" str_inch="0" sp_line_inch="0" sp_french="0"/>`
  );
  return `${declaration}<Calculator_Info name="pattern">\n${params.join("\n")}\n</Calculator_Info>`;
}

// SAGA expects sibling XML fragments, including the .xml reference to the
// packaged .xpub hoop and the historical spelling of "beetwen".
function hoops({
  threads,
  canvasCount,
  fabric,
  fabricName,
  title,
  attribution,
}: Chart) {
  const colors = threads.map(
    ({ code, name, rgb, ink, symbol }, id) =>
      `<color ColorUID="${id}" Font="_NotoSans" Unicode="${hex(symbol, 4)}" BlendsCount="0" SymbolColor="${hex(ink)}" threads_full="2" threads_half="2" threads_quarter="2" threads_back="2" threads_french="2" threads_petite="2" threads_special="2" threads_straight="2">
<concrete_color ColorPalette="DMC" ColorId="${escapeAttribute(code)}" RGB="${hex(rgb)}" Name="${escapeAttribute(name)}"/>
</color>`
  );
  const annotations = threads.map((_, id) => `<annotation id="${id}"/>`);
  return `<hoops is_protected="0" file="" color="${hex(fabric)}" scheme_color="${hex(fabric)}" grid_color="646464" grid_small_color="c8c8c8" canva_name="" canva_color_name="${fabricName}" stitches_beetwen_fat_lines="10" french_thick="4" threads_thick_1="1" threads_thick_2="1.5" threads_thick_3="2.5" threads_thick_4="3" threads_thick_5="3.5" threads_thick_6="4" threads_thick_7="4.5" threads_thick_8="5" threads_thick_9="5.5" threads_thick_10="6" threads_thick_11="6.5" threads_thick_12="7" canva_x="${canvasCount}" canva_y="${canvasCount}" stitches_outlined="1" use_outline_color="0" outline_color="000000" outline_stitch_color_alpha="0.8">
<row><hoop file="hoop_0.xml"/></row>
</hoops>
<color_infos>
${colors.join("\n")}
</color_infos>
<default_strands threads_full="2" threads_half="2" threads_quarter="2" threads_back="1" threads_french="1" threads_petite="2" threads_special="2" threads_straight="1"/>
<color_annotations>
${annotations.join("\n")}
</color_annotations>
<special_stitch_info/>
<special_stitches/>
<license chart_name="${escapeAttribute(title)}" copyright_designer_name="" customer_name="" annotation="${escapeAttribute(attribution)}"/>`;
}

function* hoop(chart: Chart) {
  let batch = `${declaration}<Properties size_x="${chart.width}" size_y="${chart.height}"/>\n<blocks>\n`;
  for (const { x, y, id } of chart.stitches()) {
    batch += `<block x="${x}" y="${y}" type="full_cross" ColorUID="${id}"/>\n`;
    if (batch.length >= 256 * 1024) {
      yield batch;
      batch = "";
    }
  }
  yield batch + "</blocks>";
}

function base64(bytes: Uint8Array) {
  if (bytes.toBase64) return bytes.toBase64();
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

// These fixed values are part of the public, account-independent XPUB
// encoding. They do not provide confidentiality or protect the chart.
const publicKey = utf8.encode("i0dLlD2bl3432rMboA6YbTOYiKWtc31n");

async function writeXpub(
  zip: Zip,
  key: CryptoKey,
  name: string,
  parts: Iterable<string>
) {
  const entry = new ZipDeflate(name, { level: 1 });
  zip.add(entry);
  let iv = utf8.encode("00RWpTlqTYwxMKRU");
  let carry = new Uint8Array(0);
  // Keep the large stitch XML out of memory. 48 bytes align both AES blocks
  // (16) and Base64 groups (3). Only the very last write may include padding.
  for (const text of parts) {
    const bytes = utf8.encode(text);
    const input = new Uint8Array(carry.length + bytes.length);
    input.set(carry);
    input.set(bytes, carry.length);
    const length = input.length - (input.length % 48);
    carry = input.slice(length);
    if (!length) continue;
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-CBC", iv },
      key,
      input.subarray(0, length)
    );
    // Web Crypto appends a full padding block to aligned input. Omit it and
    // resume CBC with the last actual ciphertext block on the next write.
    const ciphertext = new Uint8Array(encrypted, 0, length);
    iv = ciphertext.slice(-16);
    entry.push(utf8.encode(base64(ciphertext)));
  }
  const last = await crypto.subtle.encrypt({ name: "AES-CBC", iv }, key, carry);
  entry.push(utf8.encode(base64(new Uint8Array(last))), true);
}

export async function writeSaga(chart: Chart): Promise<Blob> {
  const key = await crypto.subtle.importKey(
    "raw",
    publicKey,
    "AES-CBC",
    false,
    ["encrypt"]
  );
  const { NOTO_SANS_REGULAR_BASE64 } = await import("../fonts");
  const parts: Blob[] = [];
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    // Let the browser manage completed chunks outside the JS heap. The
    // final Blob can reference them without copying a whole large archive.
    parts.push(new Blob([chunk.slice()]));
  });
  const font = new ZipDeflate("_NotoSans.ttf");
  zip.add(font);
  font.push(
    Uint8Array.from(atob(NOTO_SANS_REGULAR_BASE64), (c) => c.charCodeAt(0)),
    true
  );
  const license = new ZipDeflate("OFL.txt");
  zip.add(license);
  license.push(utf8.encode(notoLicense), true);
  await writeXpub(zip, key, "hoops.xpub", [hoops(chart)]);
  await writeXpub(zip, key, "info.xpub", [calculator(chart)]);
  await writeXpub(zip, key, "hoop_0.xpub", hoop(chart));
  zip.end();
  return new Blob(parts, { type: "application/octet-stream" });
}
