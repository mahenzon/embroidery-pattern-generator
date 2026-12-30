import { prepareChart, type ChartSource } from "./chart";
import type { Locale } from "../i18n/locale";
import { writeParadise } from "./paradise";
import { writeSaga } from "./saga";

export type ExportRequest = {
  format: "SAGA" | "Paradise";
  locale?: Locale;
  source: ChartSource;
};

export async function exportChart({ format, source, locale }: ExportRequest) {
  const chart = prepareChart(source, locale);
  return format === "SAGA" ? writeSaga(chart) : writeParadise(chart);
}
