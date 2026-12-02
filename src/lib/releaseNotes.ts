import changelog from '../../CHANGELOG.md?raw';

export const RELEASE_NOTES_PATH = '/release-notes';

interface NoteSection {
  title: string;
  notes: string[];
}

function readList(text: string) {
  return text.split(/^[-*] /m).slice(1)
    .map((item) => item.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

export const releases = changelog.replace(/<!--[\s\S]*?-->/g, '')
  .split(/^## /m).slice(1).flatMap((block) => {
    const [heading, ...lines] = block.split(/\r?\n/);
    const metadata = heading.match(/^\[(\d+\.\d+\.\d+)\](?: - (\d{4}-\d{2}-\d{2}))?/);
    if (!metadata) return [];
    const [, version, date] = metadata;
    const [intro, ...groups] = lines.join('\n').split(/^### /m);
    const listStart = intro.search(/^[-*] /m);
    const summary = (listStart < 0 ? intro : intro.slice(0, listStart)).trim().replace(/\s+/g, ' ');
    const sections: NoteSection[] = groups.map((group) => {
      const [title, ...body] = group.split('\n');
      return { title: title.trim(), notes: readList(body.join('\n')) };
    }).filter(({ notes }) => notes.length > 0);

    if (listStart >= 0) {
      sections.unshift({ title: 'Highlights', notes: readList(intro) });
    }

    return [{
      version,
      date,
      summary,
      sections,
      changeCount: sections.reduce((total, { notes }) => total + notes.length, 0),
      searchableText: [
        `v${version}`, date, summary,
        ...sections.flatMap(({ title, notes }) => [title, ...notes]),
      ].join(' ').toLowerCase(),
    }];
  });
