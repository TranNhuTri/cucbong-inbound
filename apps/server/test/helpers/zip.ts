// Reads the file list of a zip from its central directory (enough to check what a zip contains).
export function readZip(zip: Buffer): { path: string; data: Buffer }[] {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = zip.readUInt16LE(end + 10);
  let position = zip.readUInt32LE(end + 16);
  const files: { path: string; data: Buffer }[] = [];
  for (let i = 0; i < count; i++) {
    const size = zip.readUInt32LE(position + 24);
    const nameLength = zip.readUInt16LE(position + 28);
    const localOffset = zip.readUInt32LE(position + 42);
    const path = zip.subarray(position + 46, position + 46 + nameLength).toString("ascii");
    const dataStart = localOffset + 30 + zip.readUInt16LE(localOffset + 26) + zip.readUInt16LE(localOffset + 28);
    files.push({ path, data: zip.subarray(dataStart, dataStart + size) });
    position += 46 + nameLength;
  }
  return files;
}
