import { isCalendarDate } from "./primitives";
import {
  LIMITS,
  type RichNode,
  type RichSpec,
  type Scalar,
  type StateDomain,
} from "./types";

export function scalarKey(value: Scalar): string {
  return `${typeof value}:${JSON.stringify(value)}`;
}

function optionSet(values: Scalar[]): string[] {
  return [...new Set(values.map(scalarKey))].sort();
}

export function sameStateDomain(
  left: StateDomain,
  right: StateDomain,
): boolean {
  if (left.kind !== right.kind) return false;
  switch (left.kind) {
    case "boolean":
      return true;
    case "date":
      return true;
    case "number": {
      const other = right as typeof left;
      return (
        left.min === other.min &&
        left.max === other.max &&
        left.step === other.step
      );
    }
    case "option": {
      const a = optionSet(left.values);
      const b = optionSet((right as typeof left).values);
      return a.length === b.length && a.every((value, i) => value === b[i]);
    }
    case "string": {
      const other = right as typeof left;
      const a = left.ids ? [...left.ids].sort() : undefined;
      const b = other.ids ? [...other.ids].sort() : undefined;
      if (!a || !b) return a === b;
      return a.length === b.length && a.every((id, i) => id === b[i]);
    }
  }
}

/** Value-level guard for actions and for the document's own initial state. The
 * evaluator refuses unbounded scalars, so every control domain repeats those
 * bounds here; otherwise a value the controls accept would break a neighbour. */
export function stateValueFits(domain: StateDomain, value: Scalar): boolean {
  switch (domain.kind) {
    case "boolean":
      return typeof value === "boolean";
    case "number": {
      if (typeof value !== "number" || !Number.isFinite(value)) return false;
      if (Math.abs(value) > 1e12) return false;
      if (domain.min !== undefined && value < domain.min) return false;
      if (domain.max !== undefined && value > domain.max) return false;
      if (domain.step) {
        const steps = (value - (domain.min ?? 0)) / domain.step;
        // Float rounding tolerance only (never grows to a fraction of a step).
        const tol = Math.min(
          1e-5,
          Math.max(1e-7, Math.abs(steps) * Number.EPSILON * 4),
        );
        if (
          !Number.isFinite(steps) ||
          Math.abs(steps - Math.round(steps)) > tol
        )
          return false;
      }
      return true;
    }
    case "option":
      return domain.values.some((option) => option === value);
    case "string":
      if (typeof value !== "string" || value.length > LIMITS.string)
        return false;
      return !domain.ids || domain.ids.includes(value);
    case "date":
      // An empty value is the cleared state of a native date field.
      return (
        typeof value === "string" && (value === "" || isCalendarDate(value))
      );
  }
}

export function domainOfControl(control: {
  kind: "boolean" | "option" | "number" | "string";
  values?: Scalar[];
  min?: number;
  max?: number;
  step?: number;
  inputType?: "text" | "number" | "date";
  ids?: string[];
}): StateDomain {
  switch (control.kind) {
    case "boolean":
      return { kind: "boolean" };
    case "option":
      return { kind: "option", values: control.values ?? [] };
    case "number":
      return {
        kind: "number",
        min: control.min,
        max: control.max,
        step: control.step,
      };
    case "string":
      return control.inputType === "date"
        ? { kind: "date" }
        : { kind: "string", ids: control.ids };
  }
}

/** Constraints for every state key that has a control, in document order. */
export function collectStateDomains(spec: RichSpec): Map<string, StateDomain> {
  const domains = new Map<string, StateDomain>();
  const add = (key: string, domain: StateDomain) => {
    const previous = domains.get(key);
    if (!previous) domains.set(key, domain);
    else if (!sameStateDomain(previous, domain))
      throw new Error(`State key "${key}" has conflicting control constraints`);
  };
  const walk = (nodes: RichNode[]) => {
    for (const node of nodes) {
      switch (node.type) {
        case "input":
          add(
            node.stateKey,
            domainOfControl({
              kind: node.inputType === "number" ? "number" : "string",
              inputType: node.inputType ?? "text",
            }),
          );
          break;
        case "checkbox":
        case "switch":
          add(node.stateKey, { kind: "boolean" });
          break;
        case "radio":
        case "segmented":
        case "select":
          add(node.stateKey, {
            kind: "option",
            values: node.options.map((option) => option.value),
          });
          break;
        case "slider":
          add(node.stateKey, {
            kind: "number",
            min: node.min,
            max: node.max,
            step: node.step ?? 1,
          });
          break;
        case "tabs":
          add(node.stateKey, {
            kind: "string",
            ids: node.tabs.map((tab) => tab.id),
          });
          for (const tab of node.tabs) walk(tab.children);
          break;
        case "accordion":
          for (const item of node.items) walk(item.children);
          break;
        case "conditional":
          walk(node.children);
          if (node.elseChildren) walk(node.elseChildren);
          break;
      }
      if ("children" in node && node.type !== "conditional")
        walk(node.children);
    }
  };
  walk(spec.nodes);
  return domains;
}
