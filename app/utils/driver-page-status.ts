export function driverPageStatusLine(model: string, version: string): string {
  const id = model.trim();
  const ver = version.trim();

  if (!id) {
    return 'No module loaded';
  }

  if (!ver) {
    return id;
  }

  return `${id} · v${ver}`;
}
