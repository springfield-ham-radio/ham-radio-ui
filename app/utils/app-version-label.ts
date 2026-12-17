export function formatVersionWithOptionalCommit(version: string, commit: string): string {
  const trimmed = commit.trim();

  if (trimmed.length === 0) {
    return version;
  }

  return `${version} · ${trimmed}`;
}

export function headerVersionBadgeLabel(isReleaseBuild: boolean, version: string): string {
  if (isReleaseBuild) {
    return `v${version}`;
  }

  return 'Local';
}

export function headerVersionBadgeTooltip(version: string, commit: string): string {
  return `Local build · ${formatVersionWithOptionalCommit(version, commit)}`;
}

export function preferencesLocalVersionLabel(appName: string, version: string, commit: string): string {
  return `${appName} Local (${formatVersionWithOptionalCommit(version, commit)})`;
}
