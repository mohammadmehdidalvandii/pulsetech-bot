export function chunkArray<T>(array: readonly T[], size: number): T[][] {
  if (size <= 0) {
    return [Array.from(array)];
  }

  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}
