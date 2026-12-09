/**
 * Next code of a running series such as REC-001, REC-002 ...: the highest existing number + 1,
 * at least 3 digits. Values that do not follow the pattern are ignored.
 */
export const nextSequenceCode = (prefix: string, existing: string[]): string => {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  const numbers = existing.map((value) => {
    const match = value.match(pattern);
    return match ? parseInt(match[1], 10) : 0;
  });
  const next = (numbers.length > 0 ? Math.max(...numbers) : 0) + 1;
  return `${prefix}-${String(next).padStart(3, '0')}`;
};

/** Id of the next recipe: REC-001, REC-002 ... */
export const nextRecipeId = (recipes: { id: string }[]): string =>
  nextSequenceCode(
    'REC',
    recipes.map((r) => r.id)
  );
