import { strictPersonal } from './personal-schema.js';
export const MANIFEST_MAGIC = 'NOOR-MANIFEST/2\n',
  MAX_MANIFEST_BYTES = 2 * 1024 * 1024,
  MAX_CONTAINER_BYTES = 102 * 1024 * 1024 + 20;
export function encodeManifest(data) {
  strictPersonal(data);
  const files = new Map();
  for (const m of data.workspace.materials)
    for (const v of m.versions)
      if (v.attachment) {
        const a = v.attachment;
        if (!a.fileId) throw Error('分文件备份仅接受云端格式文件引用');
        const previous = files.get(a.fileId);
        if (previous && Object.keys(a).some((k) => a[k] !== previous[k])) throw Error('重复文件引用冲突');
        files.set(a.fileId, a);
      }
  const value = { format: 'noor-manifest', version: 2, data, files: [...files.values()] };
  const encoded = new TextEncoder().encode(JSON.stringify(value));
  if (encoded.length > MAX_MANIFEST_BYTES) throw Error('manifest 元数据超过 2 MiB');
  return { value, encoded };
}
export function buildManifest(data) {
  return encodeManifest(data).value;
}
export function validateManifest(value, { canonicalOrder = false } = {}) {
  if (
    !value ||
    value.format !== 'noor-manifest' ||
    value.version !== 2 ||
    Object.keys(value).sort().join() !== 'data,files,format,version' ||
    !Array.isArray(value.files)
  )
    throw Error('manifest 格式无效');
  const expected = buildManifest(value.data).files;
  // Staged offline imports require the original serialized field order.
  const matches = canonicalOrder
    ? JSON.stringify(value.files) === JSON.stringify(expected)
    : value.files.length === expected.length &&
      expected.every((entry, i) => {
        const actual = value.files[i];
        return (
          Object.keys(actual).sort().join() === Object.keys(entry).sort().join() &&
          Object.keys(entry).every((key) => entry[key] === actual[key])
        );
      });
  if (!matches) throw Error('manifest 文件关系不符');
  return value;
}
