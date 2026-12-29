import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Info,
  XCircle,
} from "lucide-react";
import type {
  ChecklistNode,
  ChecklistStatus,
  Entity,
  Expr,
  Scalar,
} from "../../core/schema";
import { resolveIcon } from "../icons";
import { Inline } from "../inline";

const STATUS_ICONS: Record<
  ChecklistStatus,
  React.ComponentType<{ size?: number; strokeWidth?: number }>
> = {
  done: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
  info: Info,
  pending: Circle,
};

/** Verification & status checklist with semantic icons and inline markdown. */
export function Checklist({
  node,
  evaluateExpr,
  entities,
  onEntity,
}: {
  node: ChecklistNode;
  evaluateExpr: (expr: Expr) => Scalar;
  entities?: Entity[];
  onEntity?: (id: string) => void;
}) {
  return (
    <section className="ru-checklist">
      {node.title && <h4 className="ru-checklist-title">{node.title}</h4>}
      <ul className="ru-checklist-list">
        {node.items.map((item, idx) => {
          const status: ChecklistStatus = item.status ?? "info";
          const Glyph =
            (item.icon ? resolveIcon(item.icon) : undefined) ??
            STATUS_ICONS[status];
          return (
            <li key={idx} className="ru-checklist-item" data-status={status}>
              <span className="ru-checklist-icon" aria-hidden="true">
                <Glyph size={16} strokeWidth={1.9} />
              </span>
              <div className="ru-checklist-copy">
                <span className="ru-checklist-text">
                  <Inline
                    text={String(evaluateExpr(item.text) ?? "")}
                    entities={entities}
                    onEntity={onEntity}
                  />
                </span>
                {item.detail !== undefined && (
                  <p className="ru-checklist-detail">
                    <Inline
                      text={String(evaluateExpr(item.detail) ?? "")}
                      entities={entities}
                      onEntity={onEntity}
                    />
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
