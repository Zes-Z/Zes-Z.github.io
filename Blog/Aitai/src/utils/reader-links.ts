/** Keep a document reference separate from its optional query and heading. */
export function readerHash(kind: 'post' | 'project', id: string, suffix = ''): string {
  return `#${kind}:${encodeURIComponent(id)}${suffix}`;
}

export function parseReaderHash(hash: string): { name: string; anchor?: string } | undefined {
  const match = /^#((?:post|project):)([^?#]+)(?:\?[^#]*)?(?:#(.*))?$/.exec(hash);
  if (!match) return;
  try {
    return { name: match[1] + decodeURIComponent(match[2]), anchor: match[3] };
  } catch {
    return;
  }
}
