export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[()]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
export function normalizeOem(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
export function generationSlug(yStart: number, yEnd: number, make: string, model: string): string {
  return `${yStart}-${yEnd}-${slugify(make)}-${slugify(model)}`;
}
