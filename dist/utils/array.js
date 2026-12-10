export function chunkArray(array, size) {
    if (size <= 0) {
        return [Array.from(array)];
    }
    const chunks = [];
    for (let i = 0; i < array.length; i += size) {
        chunks.push(array.slice(i, i + size));
    }
    return chunks;
}
