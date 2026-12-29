import {
  validateChartNode,
  validateDiagramNode,
  validateLayersNode,
  validateTableNode,
} from "./data-nodes";
import { scalarKey } from "./domains";
import { action, validateClonedExpr } from "./expr";
import {
  arr,
  BRIGHT_TONES,
  captionedImage,
  choice,
  fail,
  fields,
  iconName,
  ident,
  num,
  obj,
  scalar,
  str,
  TONES,
  url,
  type Obj,
} from "./primitives";
import { LIMITS, type Scalar } from "./types";

export interface ControlRecord {
  key: string;
  kind: "boolean" | "option" | "number" | "string";
  values?: Scalar[];
  min?: number;
  max?: number;
  step?: number;
  inputType?: "text" | "number" | "date";
  ids?: string[];
}

export interface NodeValidationContext {
  nodeIds: Set<string>;
  refs: Array<{ id: string; path: string }>;
  controls: ControlRecord[];
  stateKey: (
    v: unknown,
    kind: "boolean" | "option" | "number" | "string",
    path: string,
  ) => void;
  incrementNodeCount: (path: string) => void;
}

const NODE_TYPE_HINTS: Record<string, string> = {
  heading: 'use type "text" with variant "title" or "subtitle"',
  paragraph: 'use type "text"',
  list: 'use type "checklist", "entity-list" or "stack"',
  metric: 'use type "stat"',
  kpi: 'use type "stat"',
  badge: 'use type "status"',
  alert: 'use type "callout"',
  codeblock: 'use type "code"',
  gallery: 'use type "image-group"',
};

export function validateNode(
  value: unknown,
  path: string,
  ctx: NodeValidationContext,
): void {
  ctx.incrementNodeCount(path);
  const o = obj(value, path);
  const optional = ["id"];
  const check = (required: string[], extra: string[] = []) =>
    fields(o, ["type", ...required], [...optional, ...extra], path);
  const child = (item: unknown, childPath: string) =>
    validateNode(item, childPath, ctx);
  if (o.id !== undefined) {
    ident(o.id, `${path}.id`);
    if (ctx.nodeIds.has(o.id as string))
      fail(`${path}.id: Duplicate node id "${o.id as string}"`);
    ctx.nodeIds.add(o.id as string);
  }
  switch (o.type) {
    case "text":
      check(["content"], ["variant"]);
      validateClonedExpr(o.content, `${path}.content`);
      if (o.variant !== undefined)
        choice(
          o.variant,
          ["body", "title", "subtitle", "caption"],
          `${path}.variant`,
        );
      break;
    case "stack":
    case "row":
    case "grid":
    case "card":
      check(["children"], ["gap", "columns", "title"]);
      arr(
        o.children,
        (c, i) => child(c, `${path}.children[${i}]`),
        `${path}.children`,
      );
      if (o.gap !== undefined) num(o.gap, 0, 128, `${path}.gap`);
      if (o.columns !== undefined) {
        if (o.type !== "grid" && o.type !== "row")
          fail(`${path}.columns: columns is only valid on grid and row`);
        num(o.columns, 1, 12, `${path}.columns`);
        if (!Number.isInteger(o.columns))
          fail(`${path}.columns: Columns must be integer`);
      }
      if (o.title !== undefined) str(o.title, `${path}.title`);
      break;
    case "popover":
      check(["label", "children"]);
      str(o.label, `${path}.label`);
      arr(
        o.children,
        (c, i) => child(c, `${path}.children[${i}]`),
        `${path}.children`,
      );
      break;
    case "tooltip":
      check(["label", "text"]);
      str(o.label, `${path}.label`);
      str(o.text, `${path}.text`);
      break;
    case "video": {
      check(["src"], ["poster", "title", "caption"]);
      url(o.src, `${path}.src`);
      if (o.poster !== undefined) url(o.poster, `${path}.poster`);
      if (o.title !== undefined) str(o.title, `${path}.title`);
      if (o.caption !== undefined) str(o.caption, `${path}.caption`);
      break;
    }
    case "audio": {
      check(["src"], ["title", "caption"]);
      url(o.src, `${path}.src`);
      if (o.title !== undefined) str(o.title, `${path}.title`);
      if (o.caption !== undefined) str(o.caption, `${path}.caption`);
      break;
    }
    case "image-group": {
      check(["alt"], ["src", "items", "label", "presentation"]);
      str(o.alt, `${path}.alt`);
      const hasSrc = o.src !== undefined;
      const hasItems = o.items !== undefined;
      if (hasSrc === hasItems)
        fail(`${path}: Image group needs exactly one of src or items`);
      if (hasSrc) {
        if (!Array.isArray(o.src) || o.src.length === 0)
          fail(`${path}.src: Image group cannot be empty`);
        arr(o.src, (u, i) => url(u, `${path}.src[${i}]`), `${path}.src`);
      } else {
        if (!Array.isArray(o.items) || o.items.length === 0)
          fail(`${path}.items: Image group cannot be empty`);
        arr(
          o.items,
          (item, i) => captionedImage(item, `${path}.items[${i}]`),
          `${path}.items`,
        );
      }
      if (o.label !== undefined) str(o.label, `${path}.label`);
      if (o.presentation !== undefined)
        choice(o.presentation, ["button", "gallery"], `${path}.presentation`);
      break;
    }
    case "carousel":
      check(["children"]);
      arr(
        o.children,
        (c, i) => child(c, `${path}.children[${i}]`),
        `${path}.children`,
      );
      break;
    case "icon":
      check(["name"], ["size", "tone"]);
      iconName(o.name, `${path}.name`, "icon");
      if (o.size !== undefined) num(o.size, 8, 128, `${path}.size`);
      if (o.tone !== undefined) choice(o.tone, TONES, `${path}.tone`);
      break;
    case "stat":
      check(
        ["label", "value"],
        ["delta", "deltaLabel", "hint", "tone", "icon"],
      );
      str(o.label, `${path}.label`);
      validateClonedExpr(o.value, `${path}.value`);
      if (o.delta !== undefined) validateClonedExpr(o.delta, `${path}.delta`);
      for (const k of ["deltaLabel", "hint"])
        if (o[k] !== undefined) str(o[k], `${path}.${k}`);
      if (o.tone !== undefined)
        choice(
          o.tone,
          ["success", "warning", "danger", "accent"],
          `${path}.tone`,
        );
      if (o.icon !== undefined) iconName(o.icon, `${path}.icon`, "stat icon");
      break;
    case "progress":
      check(["value"], ["max", "label", "tone", "showValue"]);
      validateClonedExpr(o.value, `${path}.value`);
      if (o.max !== undefined)
        num(o.max, Number.MIN_VALUE, 1e12, `${path}.max`);
      if (o.label !== undefined) str(o.label, `${path}.label`);
      if (o.tone !== undefined)
        choice(
          o.tone,
          ["success", "warning", "danger", "info", "accent"],
          `${path}.tone`,
        );
      if (o.showValue !== undefined && typeof o.showValue !== "boolean")
        fail(`${path}.showValue: Expected boolean`);
      break;
    case "status":
      check(["label"], ["tone"]);
      str(o.label, `${path}.label`);
      if (o.tone !== undefined) choice(o.tone, BRIGHT_TONES, `${path}.tone`);
      break;
    case "diagram":
      validateDiagramNode(o, path, check);
      break;
    case "layers":
      validateLayersNode(o, path, check);
      break;
    case "meta": {
      check(["items"]);
      if (!Array.isArray(o.items) || o.items.length === 0)
        fail(`${path}.items: Meta strip cannot be empty`);
      arr(
        o.items,
        (entry, i) => {
          const mp = `${path}.items[${i}]`;
          const item = obj(entry, mp);
          fields(item, ["text"], ["icon"], mp);
          str(item.text, `${mp}.text`);
          if (item.icon !== undefined)
            iconName(item.icon, `${mp}.icon`, "meta icon");
        },
        `${path}.items`,
      );
      break;
    }
    case "entity-list": {
      check(["entityIds"], ["layout", "searchable", "searchPlaceholder"]);
      if (!Array.isArray(o.entityIds) || o.entityIds.length === 0)
        fail(`${path}.entityIds: Entity list cannot be empty`);
      arr(
        o.entityIds,
        (entry, i) => {
          ident(entry, `${path}.entityIds[${i}]`);
          ctx.refs.push({
            id: entry as string,
            path: `${path}.entityIds[${i}]`,
          });
        },
        `${path}.entityIds`,
      );
      if (o.layout !== undefined)
        choice(o.layout, ["compact", "feature"], `${path}.layout`);
      if (o.searchable !== undefined && typeof o.searchable !== "boolean")
        fail(`${path}.searchable: Expected boolean`);
      if (o.searchPlaceholder !== undefined) {
        str(o.searchPlaceholder, `${path}.searchPlaceholder`);
        if (o.searchable !== true)
          fail(`${path}.searchPlaceholder: searchPlaceholder needs searchable`);
      }
      break;
    }
    case "checklist": {
      check(["items"], ["title"]);
      if (o.title !== undefined) str(o.title, `${path}.title`);
      if (!Array.isArray(o.items) || o.items.length === 0)
        fail(`${path}.items: Checklist needs items`);
      if ((o.items as unknown[]).length > 30)
        fail(`${path}.items: Too many checklist items (max 30)`);
      arr(
        o.items,
        (entry, i) => {
          const cp = `${path}.items[${i}]`;
          const item = obj(entry, cp);
          fields(item, ["text"], ["status", "detail", "icon"], cp);
          validateClonedExpr(item.text, `${cp}.text`);
          if (item.status !== undefined)
            choice(
              item.status,
              ["done", "warning", "error", "info", "pending"],
              `${cp}.status`,
            );
          if (item.detail !== undefined)
            validateClonedExpr(item.detail, `${cp}.detail`);
          if (item.icon !== undefined)
            iconName(item.icon, `${cp}.icon`, "checklist icon");
        },
        `${path}.items`,
      );
      break;
    }
    case "accordion": {
      check(["items"], ["multiple"]);
      if (o.multiple !== undefined && typeof o.multiple !== "boolean")
        fail(`${path}.multiple: Expected boolean`);
      if (!Array.isArray(o.items) || o.items.length === 0)
        fail(`${path}.items: Accordion needs items`);
      if ((o.items as unknown[]).length > 20)
        fail(`${path}.items: Too many accordion items (max 20)`);
      const ids = new Set<string>();
      arr(
        o.items,
        (entry, i) => {
          const ap = `${path}.items[${i}]`;
          const item = obj(entry, ap);
          fields(
            item,
            ["id", "title", "children"],
            ["subtitle", "defaultOpen"],
            ap,
          );
          ident(item.id, `${ap}.id`);
          if (ids.has(item.id as string))
            fail(
              `${ap}.id: Duplicate accordion item id "${item.id as string}"`,
            );
          ids.add(item.id as string);
          str(item.title, `${ap}.title`);
          if (item.subtitle !== undefined) str(item.subtitle, `${ap}.subtitle`);
          if (
            item.defaultOpen !== undefined &&
            typeof item.defaultOpen !== "boolean"
          )
            fail(`${ap}.defaultOpen: Expected boolean`);
          arr(
            item.children,
            (c, j) => child(c, `${ap}.children[${j}]`),
            `${ap}.children`,
          );
        },
        `${path}.items`,
      );
      break;
    }
    case "timeline": {
      check(["items"], ["caption"]);
      if (o.caption !== undefined) str(o.caption, `${path}.caption`);
      if (!Array.isArray(o.items) || o.items.length === 0)
        fail(`${path}.items: Timeline needs items`);
      if ((o.items as unknown[]).length > 24)
        fail(`${path}.items: Too many timeline items (max 24)`);
      const ids = new Set<string>();
      arr(
        o.items,
        (entry, i) => {
          const tp = `${path}.items[${i}]`;
          const item = obj(entry, tp);
          fields(item, ["id", "time", "title"], ["detail", "tone", "icon"], tp);
          ident(item.id, `${tp}.id`);
          if (ids.has(item.id as string))
            fail(`${tp}.id: Duplicate timeline item id "${item.id as string}"`);
          ids.add(item.id as string);
          str(item.time, `${tp}.time`);
          str(item.title, `${tp}.title`);
          if (item.detail !== undefined) str(item.detail, `${tp}.detail`);
          if (item.tone !== undefined)
            choice(item.tone, BRIGHT_TONES, `${tp}.tone`);
          if (item.icon !== undefined)
            iconName(item.icon, `${tp}.icon`, "timeline icon");
        },
        `${path}.items`,
      );
      break;
    }
    case "image":
      check(["src", "alt"], ["caption"]);
      url(o.src, `${path}.src`);
      str(o.alt, `${path}.alt`);
      if (o.caption !== undefined) str(o.caption, `${path}.caption`);
      break;
    case "entity-ref":
      check(["entityId"]);
      ident(o.entityId, `${path}.entityId`);
      ctx.refs.push({ id: o.entityId as string, path: `${path}.entityId` });
      break;
    case "button":
      check(["label", "action"], ["variant", "disabled"]);
      str(o.label, `${path}.label`);
      action(o.action, `${path}.action`);
      if ((o.action as Obj).type === "open-entity")
        ctx.refs.push({
          id: (o.action as Obj).entityId as string,
          path: `${path}.action.entityId`,
        });
      if (o.variant !== undefined)
        choice(o.variant, ["primary", "secondary", "ghost"], `${path}.variant`);
      if (o.disabled !== undefined)
        validateClonedExpr(o.disabled, `${path}.disabled`);
      break;
    case "input": {
      check(["stateKey"], ["label", "placeholder", "inputType"]);
      if (o.inputType !== undefined)
        choice(o.inputType, ["text", "number", "date"], `${path}.inputType`);
      const kind = o.inputType === "number" ? "number" : "string";
      ctx.stateKey(o.stateKey, kind, `${path}.stateKey`);
      ctx.controls.push({
        key: o.stateKey as string,
        kind,
        inputType: (o.inputType as "text" | "number" | "date") ?? "text",
      });
      if (o.label !== undefined) str(o.label, `${path}.label`);
      if (o.placeholder !== undefined)
        str(o.placeholder, `${path}.placeholder`);
      break;
    }
    case "checkbox":
      check(["stateKey", "label"]);
      ctx.stateKey(o.stateKey, "boolean", `${path}.stateKey`);
      ctx.controls.push({ key: o.stateKey as string, kind: "boolean" });
      str(o.label, `${path}.label`);
      break;
    case "radio":
    case "segmented":
    case "select": {
      check(["stateKey", "options"], ["label", "layout"]);
      ctx.stateKey(o.stateKey, "option", `${path}.stateKey`);
      if (o.label !== undefined) str(o.label, `${path}.label`);
      if (o.layout !== undefined) {
        if (o.type !== "radio")
          fail(`${path}.layout: layout is only valid on radio`);
        choice(o.layout, ["row", "column"], `${path}.layout`);
      }
      if (!Array.isArray(o.options) || o.options.length === 0)
        fail(`${path}.options: Options cannot be empty`);
      const seenValues = new Set<string>();
      arr(
        o.options,
        (x, i) => {
          const op = `${path}.options[${i}]`;
          const p = obj(x, op);
          fields(p, ["label", "value"], [], op);
          str(p.label, `${op}.label`);
          scalar(p.value, `${op}.value`);
          if (p.value === null)
            fail(`${op}.value: Option value cannot be null`);
          const keySig = scalarKey(p.value as Scalar);
          if (seenValues.has(keySig))
            fail(`${op}.value: Duplicate option value`);
          seenValues.add(keySig);
        },
        `${path}.options`,
      );
      ctx.controls.push({
        key: o.stateKey as string,
        kind: "option",
        values: (o.options as Array<{ value: Scalar }>).map((x) => x.value),
      });
      break;
    }
    case "slider":
      check(["stateKey", "min", "max"], ["label", "step"]);
      ctx.stateKey(o.stateKey, "number", `${path}.stateKey`);
      num(o.min, -1e12, 1e12, `${path}.min`);
      num(o.max, -1e12, 1e12, `${path}.max`);
      if ((o.min as number) >= (o.max as number))
        fail(`${path}: Invalid slider range (min must be < max)`);
      if (o.step !== undefined)
        num(
          o.step,
          1e-9,
          (o.max as number) - (o.min as number),
          `${path}.step`,
        );
      ctx.controls.push({
        key: o.stateKey as string,
        kind: "number",
        min: o.min as number,
        max: o.max as number,
        step: (o.step as number | undefined) ?? 1,
      });
      if (o.label !== undefined) str(o.label, `${path}.label`);
      break;
    case "switch":
      check(["stateKey"], ["label"]);
      ctx.stateKey(o.stateKey, "boolean", `${path}.stateKey`);
      ctx.controls.push({ key: o.stateKey as string, kind: "boolean" });
      if (o.label !== undefined) str(o.label, `${path}.label`);
      break;
    case "computed":
      check(["expr"], ["label"]);
      validateClonedExpr(o.expr, `${path}.expr`);
      if (o.label !== undefined) str(o.label, `${path}.label`);
      break;
    case "conditional":
      check(["when", "children"], ["elseChildren"]);
      validateClonedExpr(o.when, `${path}.when`);
      arr(
        o.children,
        (c, i) => child(c, `${path}.children[${i}]`),
        `${path}.children`,
      );
      if (o.elseChildren !== undefined)
        arr(
          o.elseChildren,
          (c, i) => child(c, `${path}.elseChildren[${i}]`),
          `${path}.elseChildren`,
        );
      break;
    case "tabs": {
      check(["stateKey", "tabs"]);
      ctx.stateKey(o.stateKey, "string", `${path}.stateKey`);
      if (!Array.isArray(o.tabs) || o.tabs.length === 0)
        fail(`${path}.tabs: Tabs cannot be empty`);
      const ids = new Set<string>();
      arr(
        o.tabs,
        (t, i) => {
          const tp = `${path}.tabs[${i}]`;
          const p = obj(t, tp);
          fields(p, ["id", "label", "children"], ["icon"], tp);
          ident(p.id, `${tp}.id`);
          str(p.label, `${tp}.label`);
          if (p.icon !== undefined) iconName(p.icon, `${tp}.icon`, "tab icon");
          if (ids.has(p.id as string))
            fail(`${tp}.id: Duplicate tab id "${p.id as string}"`);
          ids.add(p.id as string);
          arr(
            p.children,
            (c, j) => child(c, `${tp}.children[${j}]`),
            `${tp}.children`,
          );
        },
        `${path}.tabs`,
      );
      ctx.controls.push({
        key: o.stateKey as string,
        kind: "string",
        ids: [...ids],
      });
      break;
    }
    case "table":
      validateTableNode(o, path, check);
      break;
    case "chart":
      validateChartNode(o, path, check);
      break;
    case "callout":
      check(["content"], ["tone", "title"]);
      if (o.title !== undefined) str(o.title, `${path}.title`);
      validateClonedExpr(o.content, `${path}.content`);
      if (o.tone !== undefined) {
        choice(
          o.tone,
          ["info", "success", "warning", "error", "danger"],
          `${path}.tone`,
        );
        if (o.tone === "danger") o.tone = "error";
      }
      break;
    case "divider":
      check([], ["label"]);
      if (o.label !== undefined) str(o.label, `${path}.label`);
      break;
    case "code":
      check(["code"], ["language", "title", "lineNumbers"]);
      str(o.code, `${path}.code`);
      if (o.language !== undefined) str(o.language, `${path}.language`);
      if (o.title !== undefined) str(o.title, `${path}.title`);
      if (o.lineNumbers !== undefined && typeof o.lineNumbers !== "boolean")
        fail(`${path}.lineNumbers: Expected boolean`);
      break;
    default: {
      const hint =
        typeof o.type === "string" ? NODE_TYPE_HINTS[o.type] : undefined;
      fail(
        `${path}.type: Unknown node type ${JSON.stringify(o.type)}${hint ? ` (${hint})` : ""}`,
      );
    }
  }
}

export function createNodeCountGuard(): (path: string) => void {
  let nodeCount = 0;
  return (path: string) => {
    if (++nodeCount > LIMITS.nodes) fail(`${path}: Node budget exceeded`);
  };
}
