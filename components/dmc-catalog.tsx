"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DMC_CATALOG, searchDmc, type CatalogEntry } from "@/lib/dmc-catalog";
import { nearestDmc } from "@/lib/dmc-matching";

function CatalogRow({ entry }: { entry: CatalogEntry }) {
  const { number, name, color, range, replacement, retired } = entry;
  const hex =
    color &&
    "#" +
      [color.r, color.g, color.b]
        .map((channel) => channel.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();
  return (
    <li className="flex items-center gap-3 py-2 text-xs">
      <span className="flex w-12 shrink-0 flex-col items-center gap-1 font-semibold">
        {hex && (
          <span
            className="h-5 w-full rounded border"
            style={{ backgroundColor: hex }}
          />
        )}
        {number}
      </span>
      <span className="min-w-0">
        <span className="block font-medium">{name}</span>
        <span className="text-muted-foreground">
          {retired && "Архив · "}
          {range}
          {hex && ` · ${hex}`}
          {replacement && ` · Замена DMC ${replacement}`}
        </span>
      </span>
    </li>
  );
}

export function DmcCatalog({ standardOnly }: { standardOnly: boolean }) {
  const [query, setQuery] = useState("");
  const input = query.trim();
  const hex = /^#[\da-f]{6}$/i.test(input)
    ? parseInt(input.slice(1), 16)
    : null;
  const match =
    hex === null
      ? null
      : nearestDmc(hex >> 16, (hex >> 8) & 255, hex & 255, standardOnly);
  const results = match
    ? DMC_CATALOG.filter((entry) => entry.color === match)
    : searchDmc(input);

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs text-muted-foreground">
        {DMC_CATALOG.length} номеров мулине. Меланжевые и архивные нити доступны
        только для справки.
      </span>
      <Input
        type="search"
        aria-label="Поиск по каталогу DMC"
        placeholder="Номер, название или #RRGGBB"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div
        role="status"
        className="flex items-center gap-2 text-xs text-muted-foreground"
      >
        {hex !== null ? (
          <>
            <span
              className="size-4 rounded border"
              style={{ backgroundColor: input }}
            />
            Ближайший оттенок к {input}
          </>
        ) : !results.length ? (
          <>
            <span className="grid size-7 place-items-center rounded-full bg-muted">
              <Search className="size-4" />
            </span>
            Ничего не найдено
          </>
        ) : (
          `Найдено: ${results.length}`
        )}
      </div>
      {!!results.length && (
        <ul
          key={input}
          aria-label="Нити DMC"
          tabIndex={0}
          className="max-h-60 divide-y overflow-y-auto rounded-md border px-3"
        >
          {results.map((entry) => (
            <CatalogRow key={entry.number} entry={entry} />
          ))}
        </ul>
      )}
    </div>
  );
}
