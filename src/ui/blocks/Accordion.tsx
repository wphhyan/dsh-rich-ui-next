import React, { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { AccordionNode, RichNode } from "../../core/schema";

export interface AccordionProps {
  node: AccordionNode;
  renderNode: (node: RichNode, index: number | string) => React.ReactNode;
}

/** Collapsible sections for FAQs, long breakdowns, and progressive disclosure. */
export const Accordion = React.memo(function Accordion({
  node,
  renderNode,
}: AccordionProps) {
  const baseId = useId();
  const multiple = node.multiple !== false;
  const [openIds, setOpenIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    for (const item of node.items) {
      if (item.defaultOpen) {
        initial.add(item.id);
        if (!multiple) break;
      }
    }
    return initial;
  });

  const toggle = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (!multiple) next.clear();
        next.add(id);
      }
      return next;
    });
  };

  return (
    <div className="ru-accordion">
      {node.items.map((item) => {
        const isOpen = openIds.has(item.id);
        const triggerId = `${baseId}-btn-${item.id}`;
        const panelId = `${baseId}-panel-${item.id}`;
        return (
          <section
            key={item.id}
            className="ru-accordion-item"
            data-open={isOpen || undefined}
          >
            <h3 className="ru-accordion-heading">
              <button
                id={triggerId}
                type="button"
                className="ru-accordion-trigger"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
              >
                <span className="ru-accordion-titles">
                  <span className="ru-accordion-title">{item.title}</span>
                  {item.subtitle && (
                    <span className="ru-accordion-subtitle">
                      {item.subtitle}
                    </span>
                  )}
                </span>
                <ChevronDown
                  size={16}
                  className="ru-accordion-chevron"
                  aria-hidden="true"
                />
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              className="ru-accordion-panel"
              hidden={!isOpen}
            >
              {isOpen && (
                <div className="ru-accordion-body">
                  {item.children.map((child, idx) =>
                    renderNode(child, `${item.id}-${idx}`),
                  )}
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
});
