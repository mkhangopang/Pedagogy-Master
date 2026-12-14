export interface ArtifactSection {
  id: string;
  headingLine: string;
  title: string;
  level: number;
  body: string;
}

/**
 * Splits a Markdown lesson artifact into cleanly editable sections by `##` / `###` headings,
 * while preserving any leading intro text and stripping institutional footer separators cleanly.
 */
export function parseArtifactSections(markdown: string): ArtifactSection[] {
  const normalized = (markdown || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const sections: ArtifactSection[] = [];
  let currentHeadingLine = '';
  let currentTitle = 'Overview';
  let currentLevel = 2;
  let buffer: string[] = [];

  const flush = () => {
    const body = buffer.join('\n').trim();
    if (!currentHeadingLine && !body) return;
    const idx = sections.length;
    sections.push({
      id: `sec-${idx}-${currentTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`,
      headingLine: currentHeadingLine,
      title: currentTitle,
      level: currentLevel,
      body,
    });
    buffer = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^(#{2,4})\s+(.+)$/);
    if (headingMatch) {
      flush();
      currentLevel = headingMatch[1].length;
      currentHeadingLine = line.trim();
      currentTitle = headingMatch[2]
        .replace(/[*_`]/g, '')
        .replace(/^[0-9]+[.)]\s*/, '')
        .trim();
    } else {
      buffer.push(line);
    }
  }
  flush();

  return sections;
}

export function serializeArtifactSections(sections: ArtifactSection[]): string {
  return sections
    .map((sec) => {
      const body = sec.body.trim();
      if (!sec.headingLine) return body;
      return body ? `${sec.headingLine}\n\n${body}` : sec.headingLine;
    })
    .filter(Boolean)
    .join('\n\n');
}

export function replaceArtifactSection(
  markdown: string,
  sectionId: string,
  newBody: string
): string {
  const sections = parseArtifactSections(markdown);
  const updated = sections.map((sec) =>
    sec.id === sectionId ? { ...sec, body: newBody.trim() } : sec
  );
  return serializeArtifactSections(updated);
}
