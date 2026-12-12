import { DMC_COLORS, DMC_REPLACEMENTS, type DmcColor } from "./dmc-colors";

// DMC articles 117, 417 and 517. Only plain stranded cotton has a single
// representative sRGB value. Reference-only entries never enter the matcher.
// Sources for numbers, shade names and historical substitutes are in README.
export interface CatalogEntry {
  number: string;
  name: string;
  range: "Mouliné Spécial" | "Variegated" | "Color Variations" | "Coloris";
  color?: DmcColor;
  retired?: boolean;
  replacement?: string;
}

const variegated: [string, string][] = [
  ["48", "Baby Pink"],
  ["51", "Burnt Orange"],
  ["52", "Violet"],
  ["53", "Steel Gray"],
  ["57", "Red"],
  ["67", "Baby Blue"],
  ["69", "Terra Cotta"],
  ["90", "Yellow"],
  ["92", "Avocado"],
  ["93", "Cornflower Blue"],
  ["94", "Khaki Green"],
  ["99", "Mauve"],
  ["105", "Tan Brown"],
  ["106", "Coral"],
  ["107", "Carnation"],
  ["111", "Mustard"],
  ["115", "Garnet"],
  ["121", "Delft Blue"],
  ["125", "Seafoam Green"],
];

const variations: [string, string][] = [
  ["4000", "Espresso"],
  ["4010", "Winter Sky"],
  ["4015", "Stormy Skies"],
  ["4017", "Polar Ice"],
  ["4020", "Tropical Waters"],
  ["4022", "Mediterranean Sea"],
  ["4025", "Caribbean Bay"],
  ["4030", "Monet's Garden"],
  ["4040", "Water Lilies"],
  ["4042", "Very Merry"],
  ["4045", "Evergreen Forest"],
  ["4047", "Emerald Isle"],
  ["4050", "Roaming Pastures"],
  ["4060", "Weeping Willow"],
  ["4065", "Morning Meadow"],
  ["4066", "Amazon Moss"],
  ["4068", "Camouflage"],
  ["4069", "Margarita"],
  ["4070", "Autumn Leaves"],
  ["4072", "Toasted Almond"],
  ["4073", "Buttercup"],
  ["4075", "Wheat Field"],
  ["4077", "Morning Sunshine"],
  ["4080", "Daffodil Fields"],
  ["4090", "Golden Oasis"],
  ["4095", "Cupcake"],
  ["4100", "Summer Breeze"],
  ["4110", "Sunrise"],
  ["4120", "Tropical Sunset"],
  ["4122", "Fall Harvest"],
  ["4124", "Bonfire"],
  ["4126", "Desert Canyon"],
  ["4128", "Gold Coast"],
  ["4129", "Peanut Brittle"],
  ["4130", "Chilean Sunset"],
  ["4135", "Terra Cotta"],
  ["4140", "Driftwood"],
  ["4145", "Sand Dune"],
  ["4150", "Desert Sand"],
  ["4160", "Glistening Pearl"],
  ["4170", "Whispering Wind"],
  ["4180", "Rose Petals"],
  ["4190", "Ocean Coral"],
  ["4200", "Wild Fire"],
  ["4205", "Caliente"],
  ["4210", "Radiant Ruby"],
  ["4211", "Azalea"],
  ["4212", "Mixed Berries"],
  ["4214", "Cotton Candy"],
  ["4215", "Northern Lights"],
  ["4220", "Lavender Fields"],
  ["4230", "Crystal Water"],
  ["4235", "Arctic Sea"],
  ["4237", "Laguna Blue"],
  ["4240", "Mid Summer Night"],
  ["4245", "Mystical Midnight"],
  ["4250", "Berry Parfait"],
  ["4255", "Orchid"],
  ["4260", "Enchanted"],
  ["4265", "Purple Pansy"],
];

const coloris: [string, string][] = [
  ["4500", "Columbine Gardens"],
  ["4501", "Wildflowers"],
  ["4502", "Camelia"],
  ["4503", "Wisteria"],
  ["4504", "Hydrangea"],
  ["4505", "Heather"],
  ["4506", "Spring"],
  ["4507", "Bougainvillea"],
  ["4508", "Frosted Countryside"],
  ["4509", "Granite Coast"],
  ["4510", "Maple"],
  ["4511", "Indian Summer"],
  ["4512", "States"],
  ["4513", "London"],
  ["4514", "Venice"],
  ["4515", "Paris"],
  ["4516", "Black Forest"],
  ["4517", "Elves"],
  ["4518", "Cottage"],
  ["4519", "Jingle Bells"],
  ["4520", "Christmas Story"],
  ["4521", "Wide Open Spaces"],
  ["4522", "Canadian Night"],
  ["4523", "North Wind"],
];

const retiredSolids: [string, string, string?][] = [
  ["222", "Shell Pink", "221"],
  ["303", "Medium Dark Red", "304"],
  ["401", "Mahogany", "402"],
  ["473", "Very Ultra Light Avocado Green", "472"],
  ["474", "Ultra Dark Deep Blue", "823"],
  ["475", "Very Dark Deep Blue", "820"],
  ["476", "Deep Blue", "336"],
  ["477", "Medium Deep Blue", "791"],
  ["478", "Light Deep Blue", "792"],
  ["479", "Very Light Deep Blue", "156"],
  ["516", "Deep Royal Blue", "796"],
  ["591", "Very Dark Teal Blue", "3808"],
  ["614", "Extreme Light Drab Brown", "613"],
  ["724", "Winnie The Pooh Gold"],
  ["771", "Sunshine", "744"],
  ["868", "Dark Coffee Brown", "801"],
  ["896", "Ultra Very Light Dusty Rose", "963"],
  ["929", "Bright Antique Blue", "3750"],
  ["974", "Winnie The Pooh Gold 2"],
  ["3367", "Dark Garnet", "814"],
  ["3684", "Extremely Dark Garnet", "902"],
  ["3880", "Medium Shell Pink", "3722"],
  ["3881", "Pine Green", "3364"],
  ["3882", "Dark Coffee Brown", "801"],
  ["3883", "Light Orange Spice", "722"],
  ["3884", "Dark Tin", "04"],
  ["3885", "Very Dark Baby Blue", "312"],
  ["3886", "Very Dark Fuchsia", "35"],
  ["3887", "Ultra Dark Lavender", "3837"],
  ["3888", "Medium Antique Violet", "3041"],
  ["3889", "Light Lemon", "445"],
  ["3890", "Light Bright Turquoise", "3846"],
  ["3891", "Dark Bright Turquoise", "3844"],
  ["3892", "Light Pumpkin", "970"],
  ["3893", "Ultra Very Light Beige Brown", "543"],
  ["3894", "Light Parrot Green", "907"],
  ["3895", "Light Beaver Gray", "648"],
];

const retiredVariegated: [string, string][] = [
  ["49", "Burnt Sage"],
  ["61", "Topaz"],
  ["62", "Dusty Rose"],
  ["75", "Cranberry"],
  ["91", "Turquoise"],
  ["95", "Purple"],
  ["101", "Spring Green"],
  ["102", "Dark Violet"],
  ["103", "Royal Blue"],
  ["104", "Lemon"],
  ["108", "Yellow Orange"],
  ["112", "Salmon"],
  ["113", "Wedgewood Blue"],
  ["114", "Lime Green"],
  ["116", "Cyclamen Pink"],
  ["122", "Olive Green"],
  ["123", "Teal"],
  ["124", "Periwinkle"],
  ["126", "Lavender"],
  ["127", "Just Cross Stitch"],
];

function multicolor(
  range: CatalogEntry["range"],
  list: [string, string][],
  retired = false
): CatalogEntry[] {
  return list.map(([number, name]) => ({ number, name, range, retired }));
}

const entries: CatalogEntry[] = [
  ...DMC_COLORS.map((color) => ({
    number: color.number,
    name: color.name,
    range: "Mouliné Spécial" as const,
    color,
    replacement: DMC_REPLACEMENTS.get(color.number),
  })),
  ...multicolor("Variegated", variegated),
  ...multicolor("Color Variations", variations),
  ...multicolor("Coloris", coloris),
  ...retiredSolids.map(([number, name, replacement]) => ({
    number,
    name,
    replacement,
    retired: true,
    range: "Mouliné Spécial" as const,
  })),
  ...multicolor("Variegated", retiredVariegated, true),
];

const byNumber = new Intl.Collator("en", { numeric: true });
export const DMC_CATALOG = entries.sort(
  (a, b) =>
    Number(!!a.retired) - Number(!!b.retired) ||
    byNumber.compare(a.number, b.number)
);

export function searchDmc(query: string) {
  const key = query
    .trim()
    .toLowerCase()
    .replace(/^dmc\s*/, "")
    .replace(/^#/, "");
  if (!key) return DMC_CATALOG;
  // Accept 1, 01 and legacy zero-padded skein numbers, without changing
  // the canonical codes used by the chart and its exports.
  const code = /^\d+$/.test(key)
    ? key.replace(/^0+(?=\d)/, "").padStart(2, "0")
    : key === "white"
      ? "blanc"
      : key;
  const exact = DMC_CATALOG.find((item) => item.number.toLowerCase() === code);
  const matches = DMC_CATALOG.filter(
    (item) =>
      item !== exact &&
      (item.number.toLowerCase().startsWith(key) ||
        item.name.toLowerCase().includes(key) ||
        item.range.toLowerCase().includes(key))
  );
  return exact ? [exact, ...matches] : matches;
}
