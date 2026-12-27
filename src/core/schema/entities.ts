import {
  arr,
  choice,
  fail,
  fields,
  galleryImage,
  ident,
  obj,
  scalar,
  str,
  url,
} from "./primitives";

export function validateEntities(
  entities: unknown,
  entityIds: Set<string>,
  refs: Array<{ id: string; path: string }>,
): void {
  arr(
    entities,
    (v, i) => {
      const ep = `$.entities[${i}]`;
      const e = obj(v, ep);
      fields(
        e,
        ["id", "kind", "title"],
        [
          "subtitle",
          "description",
          "image",
          "images",
          "facts",
          "cast",
          "sources",
          "related",
          "badge",
          "thumbShape",
          "galleryLayout",
        ],
        ep,
      );
      ident(e.id, `${ep}.id`);
      str(e.kind, `${ep}.kind`);
      str(e.title, `${ep}.title`);
      if (entityIds.has(e.id as string))
        fail(`${ep}.id: Duplicate entity id "${e.id as string}"`);
      entityIds.add(e.id as string);
      for (const k of ["subtitle", "description"])
        if (e[k] !== undefined) str(e[k], `${ep}.${k}`);
      if (e.image !== undefined) url(e.image, `${ep}.image`);
      if (e.images !== undefined)
        arr(
          e.images,
          (img, idx) => galleryImage(img, `${ep}.images[${idx}]`),
          `${ep}.images`,
        );
      if (e.facts !== undefined)
        arr(
          e.facts,
          (f, idx) => {
            const fp = `${ep}.facts[${idx}]`;
            const x = obj(f, fp);
            fields(x, ["label", "value"], [], fp);
            str(x.label, `${fp}.label`);
            scalar(x.value, `${fp}.value`);
          },
          `${ep}.facts`,
        );
      if (e.cast !== undefined)
        arr(
          e.cast,
          (member, idx) => {
            const cp = `${ep}.cast[${idx}]`;
            const x = obj(member, cp);
            fields(x, ["name"], ["role", "image"], cp);
            str(x.name, `${cp}.name`);
            if (x.role !== undefined) str(x.role, `${cp}.role`);
            if (x.image !== undefined) url(x.image, `${cp}.image`);
          },
          `${ep}.cast`,
        );
      if (e.sources !== undefined)
        arr(
          e.sources,
          (f, idx) => {
            const sp = `${ep}.sources[${idx}]`;
            const x = obj(f, sp);
            fields(x, ["title", "url"], [], sp);
            str(x.title, `${sp}.title`);
            url(x.url, `${sp}.url`);
          },
          `${ep}.sources`,
        );
      if (e.badge !== undefined) {
        const bp = `${ep}.badge`;
        const badge = obj(e.badge, bp);
        fields(badge, ["label"], ["tone"], bp);
        str(badge.label, `${bp}.label`);
        if (badge.tone !== undefined)
          choice(
            badge.tone,
            ["success", "info", "warning", "danger", "accent"],
            `${bp}.tone`,
          );
      }
      if (e.thumbShape !== undefined)
        choice(
          e.thumbShape,
          ["poster", "square", "landscape"],
          `${ep}.thumbShape`,
        );
      if (e.galleryLayout !== undefined)
        choice(e.galleryLayout, ["paired", "single"], `${ep}.galleryLayout`);
      if (e.related !== undefined)
        arr(
          e.related,
          (r, idx) => {
            ident(r, `${ep}.related[${idx}]`);
            refs.push({ id: r as string, path: `${ep}.related[${idx}]` });
          },
          `${ep}.related`,
        );
    },
    "$.entities",
  );
}
