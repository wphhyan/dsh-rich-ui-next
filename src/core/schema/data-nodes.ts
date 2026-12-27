import { validateClonedExpr } from "./expr";
import {
  arr,
  BRIGHT_TONES,
  choice,
  fail,
  fields,
  iconName,
  ident,
  num,
  obj,
  str,
  type Obj,
} from "./primitives";

export function validateDiagramNode(
  o: Obj,
  path: string,
  check: (required: string[], extra?: string[]) => void,
): void {
  check(["steps"], ["direction", "caption"]);
  if (o.direction !== undefined)
    choice(o.direction, ["horizontal", "vertical"], `${path}.direction`);
  if (o.caption !== undefined) str(o.caption, `${path}.caption`);
  if (!Array.isArray(o.steps) || o.steps.length === 0)
    fail(`${path}.steps: Diagram needs steps`);
  if ((o.steps as unknown[]).length > 12)
    fail(`${path}.steps: Too many diagram steps (max 12)`);
  const ids = new Set<string>();
  arr(
    o.steps,
    (value, i) => {
      const sp = `${path}.steps[${i}]`;
      const step = obj(value, sp);
      fields(
        step,
        ["id", "label"],
        ["detail", "tone", "connector", "depth"],
        sp,
      );
      ident(step.id, `${sp}.id`);
      str(step.label, `${sp}.label`);
      if (ids.has(step.id as string))
        fail(`${sp}.id: Duplicate diagram step "${step.id as string}"`);
      ids.add(step.id as string);
      if (step.detail !== undefined) str(step.detail, `${sp}.detail`);
      if (step.tone !== undefined)
        choice(step.tone, BRIGHT_TONES, `${sp}.tone`);
      if (step.connector !== undefined) str(step.connector, `${sp}.connector`);
      if (step.depth !== undefined) {
        num(step.depth, 0, 2, `${sp}.depth`);
        if (!Number.isInteger(step.depth))
          fail(`${sp}.depth: Depth must be integer`);
      }
    },
    `${path}.steps`,
  );
}

export function validateLayersNode(
  o: Obj,
  path: string,
  check: (required: string[], extra?: string[]) => void,
): void {
  check(["layers"], ["caption"]);
  if (o.caption !== undefined) str(o.caption, `${path}.caption`);
  const walk = (value: unknown, depth: number, lp: string) => {
    if (!Array.isArray(value) || value.length === 0)
      fail(`${lp}: Layers need entries`);
    const entries = value as unknown[];
    if (entries.length > 6) fail(`${lp}: Too many layers (max 6)`);
    arr(
      entries,
      (entry, i) => {
        const ep = `${lp}[${i}]`;
        const layer = obj(entry, ep);
        fields(
          layer,
          ["title"],
          ["detail", "icon", "tone", "items", "layers"],
          ep,
        );
        str(layer.title, `${ep}.title`);
        if (layer.detail !== undefined) str(layer.detail, `${ep}.detail`);
        if (layer.icon !== undefined)
          iconName(layer.icon, `${ep}.icon`, "layer icon");
        if (layer.tone !== undefined)
          choice(layer.tone, BRIGHT_TONES, `${ep}.tone`);
        if (layer.items !== undefined) {
          if (!Array.isArray(layer.items) || layer.items.length === 0)
            fail(`${ep}.items: Layer items cannot be empty`);
          const members = layer.items as unknown[];
          if (members.length > 6)
            fail(`${ep}.items: Too many layer items (max 6)`);
          arr(
            members,
            (member, j) => {
              const mp = `${ep}.items[${j}]`;
              const item = obj(member, mp);
              fields(item, ["label"], ["detail", "icon", "tone"], mp);
              str(item.label, `${mp}.label`);
              if (item.detail !== undefined) str(item.detail, `${mp}.detail`);
              if (item.icon !== undefined)
                iconName(item.icon, `${mp}.icon`, "layer item icon");
              if (item.tone !== undefined)
                choice(item.tone, BRIGHT_TONES, `${mp}.tone`);
            },
            `${ep}.items`,
          );
        }
        if (layer.layers !== undefined) {
          if (depth >= 2) fail(`${ep}.layers: Layers nest too deep`);
          walk(layer.layers, depth + 1, `${ep}.layers`);
        }
        if (layer.items !== undefined && layer.layers !== undefined)
          fail(`${ep}: A layer cannot hold items and nested layers together`);
      },
      lp,
    );
  };
  walk(o.layers, 0, `${path}.layers`);
}

export function validateTableNode(
  o: Obj,
  path: string,
  check: (required: string[], extra?: string[]) => void,
): void {
  check(
    ["columns", "rows"],
    ["sortable", "filterable", "filterPlaceholder", "caption", "empty"],
  );
  const keys = new Set<string>();
  arr(
    o.columns,
    (c, i) => {
      const cp = `${path}.columns[${i}]`;
      const p = obj(c, cp);
      fields(
        p,
        ["key", "label"],
        ["align", "format", "tones", "max", "tone"],
        cp,
      );
      ident(p.key, `${cp}.key`);
      str(p.label, `${cp}.label`);
      if (p.align !== undefined)
        choice(p.align, ["left", "right", "center"], `${cp}.align`);
      if (p.format !== undefined)
        choice(
          p.format,
          ["text", "number", "status", "progress"],
          `${cp}.format`,
        );
      if (p.max !== undefined) {
        num(p.max, Number.MIN_VALUE, 1e12, `${cp}.max`);
        if (p.format !== "progress")
          fail(`${cp}.max: max requires format: progress`);
      }
      if (p.tone !== undefined) {
        choice(
          p.tone,
          ["accent", "success", "warning", "danger", "info"],
          `${cp}.tone`,
        );
        if (p.format !== "progress")
          fail(`${cp}.tone: tone requires format: progress`);
      }
      if (p.tones !== undefined) {
        if (p.format !== "status")
          fail(`${cp}.tones: tones require format: status`);
        const tones = obj(p.tones, `${cp}.tones`);
        const entries = Object.entries(tones);
        if (entries.length === 0 || entries.length > 32)
          fail(`${cp}.tones: Invalid tone map size`);
        for (const [label, tone] of entries) {
          if (label.length === 0 || label.length > 64)
            fail(`${cp}.tones: Invalid tone label`);
          choice(tone, BRIGHT_TONES, `${cp}.tones[${JSON.stringify(label)}]`);
        }
      }
      if (keys.has(p.key as string))
        fail(`${cp}.key: Duplicate column "${p.key as string}"`);
      keys.add(p.key as string);
    },
    `${path}.columns`,
  );
  arr(
    o.rows,
    (r, i) => {
      const rp = `${path}.rows[${i}]`;
      for (const [k, v] of Object.entries(obj(r, rp))) {
        if (!keys.has(k))
          fail(
            `${rp}.${k}: Unknown table column (declared: ${[...keys].join(", ")})`,
          );
        validateClonedExpr(v, `${rp}.${k}`);
      }
    },
    `${path}.rows`,
  );
  for (const k of ["sortable", "filterable"])
    if (o[k] !== undefined && typeof o[k] !== "boolean")
      fail(`${path}.${k}: Expected boolean`);
  if (o.filterPlaceholder !== undefined) {
    str(o.filterPlaceholder, `${path}.filterPlaceholder`);
    if (o.filterable !== true)
      fail(`${path}.filterPlaceholder: filterPlaceholder needs filterable`);
  }
  if (o.caption !== undefined) str(o.caption, `${path}.caption`);
  if (o.empty !== undefined) str(o.empty, `${path}.empty`);
}

export function validateChartNode(
  o: Obj,
  path: string,
  check: (required: string[], extra?: string[]) => void,
): void {
  check(
    ["kind"],
    [
      "data",
      "categories",
      "series",
      "points",
      "unit",
      "xUnit",
      "caption",
      "zeroBaseline",
    ],
  );
  choice(
    o.kind,
    ["bar", "horizontal-bar", "line", "area", "donut", "scatter"],
    `${path}.kind`,
  );
  if (o.zeroBaseline !== undefined) {
    if (typeof o.zeroBaseline !== "boolean")
      fail(`${path}.zeroBaseline: Expected boolean`);
    if (o.kind !== "line" && o.kind !== "area")
      fail(`${path}.zeroBaseline: zeroBaseline requires kind: line or area`);
  }
  if (o.kind === "scatter") {
    if (
      o.data !== undefined ||
      o.series !== undefined ||
      o.categories !== undefined
    )
      fail(`${path}: Scatter uses points only`);
    if (!Array.isArray(o.points) || o.points.length === 0)
      fail(`${path}.points: Scatter needs points`);
    if ((o.points as unknown[]).length > 200)
      fail(`${path}.points: Too many scatter points (max 200)`);
    arr(
      o.points,
      (point, i) => {
        const pp = `${path}.points[${i}]`;
        const p = obj(point, pp);
        fields(p, ["x", "y"], ["label"], pp);
        num(p.x, -1e12, 1e12, `${pp}.x`);
        num(p.y, -1e12, 1e12, `${pp}.y`);
        if (p.label !== undefined) str(p.label, `${pp}.label`);
      },
      `${path}.points`,
    );
    if (o.xUnit !== undefined) str(o.xUnit, `${path}.xUnit`);
    if (o.unit !== undefined) str(o.unit, `${path}.unit`);
    if (o.caption !== undefined) str(o.caption, `${path}.caption`);
    return;
  }
  if (o.points !== undefined)
    fail(`${path}.points: points require kind: scatter`);
  if (o.xUnit !== undefined)
    fail(`${path}.xUnit: xUnit requires kind: scatter`);
  if (o.data !== undefined && o.series !== undefined)
    fail(`${path}: Chart uses data or series, not both`);
  if (o.data === undefined && o.series === undefined)
    fail(`${path}: Chart needs data or series`);
  if (o.categories !== undefined && o.series === undefined)
    fail(`${path}.categories: categories require series`);
  if (o.data !== undefined) {
    if (!Array.isArray(o.data) || o.data.length === 0)
      fail(`${path}.data: Chart data cannot be empty`);
    arr(
      o.data,
      (d, i) => {
        const dp = `${path}.data[${i}]`;
        const p = obj(d, dp);
        fields(p, ["label", "value"], [], dp);
        str(p.label, `${dp}.label`);
        validateClonedExpr(p.value, `${dp}.value`);
      },
      `${path}.data`,
    );
  }
  if (o.series !== undefined) {
    if (o.kind === "donut") fail(`${path}.series: Donut uses data only`);
    if (!Array.isArray(o.categories) || o.categories.length === 0)
      fail(`${path}.categories: Series needs categories`);
    arr(
      o.categories,
      (c, i) => str(c, `${path}.categories[${i}]`),
      `${path}.categories`,
    );
    const length = (o.categories as unknown[]).length;
    if (!Array.isArray(o.series) || o.series.length === 0)
      fail(`${path}.series: Series cannot be empty`);
    if ((o.series as unknown[]).length > 6)
      fail(`${path}.series: Too many chart series (max 6)`);
    arr(
      o.series,
      (s, i) => {
        const sp = `${path}.series[${i}]`;
        const p = obj(s, sp);
        fields(p, ["label", "values"], [], sp);
        str(p.label, `${sp}.label`);
        if (!Array.isArray(p.values) || p.values.length !== length)
          fail(`${sp}.values: Series length must match categories (${length})`);
        (p.values as unknown[]).forEach((v, j) =>
          validateClonedExpr(v, `${sp}.values[${j}]`),
        );
      },
      `${path}.series`,
    );
  }
  if (o.unit !== undefined) str(o.unit, `${path}.unit`);
  if (o.caption !== undefined) str(o.caption, `${path}.caption`);
}
