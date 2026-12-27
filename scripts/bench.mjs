import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { gzipSync } from "node:zlib";
import { parseRichSpec } from "../lib/host/index.js";

function makeNearBudgetSpec() {
  const entities = Array.from({ length: 30 }, (_, i) => ({
    id: `item-${i}`,
    kind: "Service",
    title: `Service ${i}`,
    subtitle: `Region ${i % 4}`,
    facts: [
      { label: "Tier", value: i % 3 === 0 ? "Core" : "Edge" },
      { label: "Latency", value: 12 + (i % 9) * 3 },
    ],
  }));

  const categories = Array.from({ length: 40 }, (_, i) => `D${i + 1}`);
  const lineSeries = Array.from({ length: 6 }, (_, s) => ({
    label: `Series ${s + 1}`,
    values: Array.from({ length: 40 }, (_, i) =>
      Math.round(50 + s * 15 + Math.sin(i / 3) * 20),
    ),
  }));

  const scatterPoints = Array.from({ length: 200 }, (_, i) => ({
    x: i * 1.5,
    y: Math.round(20 + (i % 37) * 2.1),
    label: `P${i}`,
  }));

  const tableRows = Array.from({ length: 500 }, (_, r) => ({
    id: `R-${r + 1}`,
    name: `Record ${r + 1}`,
    region: ["AP", "EU", "US", "CN"][r % 4],
    status: r % 5 === 0 ? "Warn" : "OK",
    score: {
      op: "round",
      args: [
        {
          op: "mul",
          args: [r % 100, { state: "factor" }],
        },
        1,
      ],
    },
    progress: r % 101,
  }));

  return {
    version: 1,
    title: "Near-Budget Benchmark Document",
    initialState: { factor: 1.25 },
    entities,
    nodes: [
      {
        type: "slider",
        stateKey: "factor",
        label: "Score multiplier",
        min: 0.5,
        max: 2.5,
        step: 0.25,
      },
      {
        type: "chart",
        kind: "line",
        categories,
        series: lineSeries,
        unit: "ms",
      },
      {
        type: "chart",
        kind: "scatter",
        points: scatterPoints,
        xUnit: "rpm",
        unit: "ms",
      },
      {
        type: "table",
        sortable: true,
        filterable: true,
        columns: [
          { key: "id", label: "ID" },
          { key: "name", label: "Name" },
          { key: "region", label: "Region" },
          {
            key: "status",
            label: "Status",
            format: "status",
            tones: { OK: "success", Warn: "warning" },
          },
          { key: "score", label: "Score", format: "number", align: "right" },
          { key: "progress", label: "Progress", format: "progress", max: 100 },
        ],
        rows: tableRows,
      },
    ],
  };
}

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const p95 =
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  return { median, p95 };
}

function bench(name, fn, warmup = 5, runs = 30) {
  for (let i = 0; i < warmup; i++) fn();
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    fn();
    samples.push(performance.now() - start);
  }
  const { median, p95 } = stats(samples);
  console.log(
    `${name}: median=${median.toFixed(2)} ms, p95=${p95.toFixed(2)} ms (${runs} runs)`,
  );
}

const spec = makeNearBudgetSpec();
const rawJson = JSON.stringify(spec);
console.log(
  `Near-budget fixture: ${Buffer.byteLength(rawJson).toLocaleString()} bytes (500x6 table, 6x40 line, 200 scatter, 30 entities)`,
);

bench("JSON.parse + parseRichSpec (valid)", () => {
  parseRichSpec(JSON.parse(rawJson));
});

const badSpec = structuredClone(spec);
badSpec.nodes.push({ type: "heading", content: "invalid node" });
badSpec.entities.push({ id: "bad", kind: "Svc" });
bench("parseRichSpec (reject invalid)", () => {
  try {
    parseRichSpec(badSpec);
  } catch {
    /* expected */
  }
});

for (const file of ["lib/host/client.js", "lib/host/index.js"]) {
  const buf = readFileSync(file);
  const gz = gzipSync(buf).length;
  console.log(
    `${file}: raw=${buf.length.toLocaleString()} B (${(buf.length / 1024).toFixed(2)} kB), gzip=${gz.toLocaleString()} B (${(gz / 1024).toFixed(2)} kB)`,
  );
}
