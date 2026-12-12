import { prepareChart, type ChartSource } from "./chart";
import { writeParadise } from "./paradise";
import { writeSaga } from "./saga";

export type ExportRequest = {
  format: "SAGA" | "Paradise";
  source: ChartSource;
};

export async function exportChart({ format, source }: ExportRequest) {
  const chart = prepareChart(source);
  return format === "SAGA" ? writeSaga(chart) : writeParadise(chart);
}
