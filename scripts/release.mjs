import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const readJson = (path) => JSON.parse(read(path));

function compareVersions(left, right) {
  const parts = right.split('.');
  for (const [index, part] of left.split('.').entries()) {
    const difference = BigInt(part) - BigInt(parts[index]);
    if (difference) return difference > 0n ? 1 : -1;
  }
  return 0;
}

function releaseNotes(version) {
  const changelog = read('CHANGELOG.md');
  const sections = [...changelog.matchAll(/^## \[([^\]\r\n]+)\][^\r\n]*/gm)];
  const published = sections.filter((section) => section[1] !== 'Unreleased');

  if (published[0]?.[1] !== version) {
    throw new Error(`The newest version in CHANGELOG.md must be [${version}].`);
  }

  for (const [index, section] of published.entries()) {
    const previous = published[index - 1];
    if (!stableVersion.test(section[1]) || (previous && compareVersions(previous[1], section[1]) <= 0)) {
      throw new Error(`Changelog releases must use unique versions in descending order. Check [${section[1]}].`);
    }
  }

  const current = published[0];
  const next = sections[sections.indexOf(current) + 1];
  const notes = changelog.slice(current.index + current[0].length, next?.index)
    .replace(/<!--[\s\S]*?-->/g, '').trim();
  if (!notes) throw new Error(`Add release notes under [${version}] in CHANGELOG.md.`);
  return notes;
}

function main() {
  const { values } = parseArgs({
    options: {
      expect: { type: 'string' },
      build: { type: 'boolean' },
      notes: { type: 'boolean' },
    },
  });

  const { version } = readJson('package.json');
  const lock = readJson('package-lock.json');
  if (typeof version !== 'string' || !stableVersion.test(version)) {
    throw new Error('Set a stable major.minor.patch version in package.json.');
  }
  if (lock.version !== version || lock.packages?.['']?.version !== version) {
    throw new Error('package-lock.json and package.json must have the same version. Use npm version to update both.');
  }
  if (values.expect !== undefined && values.expect !== version) {
    throw new Error(`Requested version "${values.expect}" does not match package.json (${version}).`);
  }

  const notes = releaseNotes(version);
  if (values.build) {
    const built = readJson('dist/version.json');
    if (built.version !== version || typeof built.buildId !== 'string' || !built.buildId) {
      throw new Error(`dist/version.json must identify a build of v${version}.`);
    }
    if (process.env.GITHUB_ACTIONS === 'true' && built.commit !== process.env.GITHUB_SHA) {
      throw new Error('dist/version.json must identify the commit checked out by GitHub Actions.');
    }
  }

  console.log(values.notes ? notes : `Release metadata verified for v${version}.`);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
