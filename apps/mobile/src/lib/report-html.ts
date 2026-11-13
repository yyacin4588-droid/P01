export interface ReportLabels {
  readonly title: string;
  readonly project: string;
  readonly company: string;
  readonly reference: string;
  readonly visitDate: string;
  readonly status: string;
  readonly purpose: string;
  readonly weather: string;
  readonly attendees: string;
  readonly notes: string;
  readonly observations: string;
  readonly snags: string;
  readonly photos: string;
  readonly generatedAt: string;
  readonly noData: string;
  readonly severity: string;
  readonly priority: string;
  readonly description: string;
  readonly page: string;
}

export interface ReportPhoto {
  readonly caption: string | null;
  readonly dataUri: string;
}

export interface ReportRow {
  readonly reference: string;
  readonly title: string;
  readonly description: string;
  readonly level: string;
  readonly status: string;
}

export interface VisitReportInput {
  readonly locale: string;
  readonly direction: 'rtl' | 'ltr';
  readonly labels: ReportLabels;
  readonly projectName: string;
  readonly projectCode: string;
  readonly tenantName: string;
  readonly generatedAt: string;
  readonly visit: {
    readonly reference: string;
    readonly title: string;
    readonly visitDate: string;
    readonly status: string;
    readonly purpose: string;
    readonly weather: string;
    readonly attendees: readonly string[];
    readonly notes: string;
  };
  readonly observations: readonly ReportRow[];
  readonly snags: readonly ReportRow[];
  readonly photos: readonly ReportPhoto[];
}

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

function row(label: string, value: string): string {
  return `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`;
}

function section(title: string, rows: readonly ReportRow[], labels: ReportLabels): string {
  if (rows.length === 0) {
    return `<section><h2>${escapeHtml(title)}</h2><p class="muted">${escapeHtml(labels.noData)}</p></section>`;
  }
  const body = rows
    .map(
      (item) => `<tr>
        <td class="mono">${escapeHtml(item.reference)}</td>
        <td><strong>${escapeHtml(item.title)}</strong>${
          item.description ? `<div class="muted">${escapeHtml(item.description)}</div>` : ''
        }</td>
        <td>${escapeHtml(item.level)}</td>
        <td>${escapeHtml(item.status)}</td>
      </tr>`,
    )
    .join('');
  return `<section>
    <h2>${escapeHtml(title)} <span class="count">${rows.length}</span></h2>
    <table class="grid">
      <thead><tr>
        <th>${escapeHtml(labels.reference)}</th>
        <th>${escapeHtml(labels.description)}</th>
        <th>${escapeHtml(labels.severity)}</th>
        <th>${escapeHtml(labels.status)}</th>
      </tr></thead>
      <tbody>${body}</tbody>
    </table>
  </section>`;
}

/**
 * Builds the printable HTML used by expo-print. Every value is escaped because
 * field records are user input. The document is self-contained and uses no
 * remote assets so it also works on a device without connectivity.
 */
export function buildVisitReportHtml(input: VisitReportInput): string {
  const { labels } = input;
  const attendees =
    input.visit.attendees.length > 0
      ? input.visit.attendees.map((name) => `<li>${escapeHtml(name)}</li>`).join('')
      : `<li class="muted">${escapeHtml(labels.noData)}</li>`;
  const photos =
    input.photos.length > 0
      ? `<section><h2>${escapeHtml(labels.photos)} <span class="count">${input.photos.length}</span></h2>
          <div class="photos">${input.photos
            .map(
              (photo) => `<figure>
                <img src="${escapeHtml(photo.dataUri)}" alt="${escapeHtml(photo.caption ?? '')}" />
                ${photo.caption ? `<figcaption>${escapeHtml(photo.caption)}</figcaption>` : ''}
              </figure>`,
            )
            .join('')}</div>
        </section>`
      : '';
  const notes = input.visit.notes
    ? `<section><h2>${escapeHtml(labels.notes)}</h2><p class="pre">${escapeHtml(input.visit.notes)}</p></section>`
    : '';
  return `<!DOCTYPE html>
<html lang="${escapeHtml(input.locale)}" dir="${input.direction}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(labels.title)} — ${escapeHtml(input.visit.reference)}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      font-family: "Helvetica Neue", Arial, "Segoe UI", sans-serif;
      color: #12202f;
      margin: 0;
      padding: 28px 32px;
      font-size: 12px;
      line-height: 1.5;
    }
    header { border-bottom: 2px solid #0e7490; padding-bottom: 14px; margin-bottom: 18px; }
    .brand { color: #0e7490; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; }
    h1 { font-size: 21px; margin: 4px 0 2px; }
    .subtitle { color: #5a677c; font-size: 12px; }
    h2 { font-size: 14px; margin: 22px 0 8px; color: #0f1b2d; }
    .count { color: #5a677c; font-weight: normal; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; }
    table.meta th { width: 26%; text-align: start; font-weight: 600; color: #5a677c; padding: 5px 0; vertical-align: top; }
    table.meta td { padding: 5px 0; }
    table.grid { border: 1px solid #d9e0ea; }
    table.grid th, table.grid td { border: 1px solid #d9e0ea; padding: 6px 8px; text-align: start; vertical-align: top; }
    table.grid thead th { background: #eef2f7; font-size: 11px; color: #33465f; }
    .mono { font-family: "SFMono-Regular", Consolas, monospace; font-size: 10.5px; white-space: nowrap; }
    .muted { color: #5a677c; }
    .pre { white-space: pre-wrap; }
    ul { margin: 4px 0; padding-inline-start: 18px; }
    .photos { display: flex; flex-wrap: wrap; gap: 10px; }
    figure { margin: 0; width: 160px; }
    figure img { width: 160px; height: 120px; object-fit: cover; border: 1px solid #d9e0ea; border-radius: 4px; }
    figcaption { font-size: 10.5px; color: #5a677c; margin-top: 3px; }
    footer { margin-top: 26px; padding-top: 10px; border-top: 1px solid #d9e0ea; color: #5a677c; font-size: 10px; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <header>
    <div class="brand">P01 Chantier</div>
    <h1>${escapeHtml(labels.title)}</h1>
    <div class="subtitle">${escapeHtml(input.projectName)} (${escapeHtml(input.projectCode)}) · ${escapeHtml(input.tenantName)}</div>
  </header>

  <table class="meta">
    ${row(labels.reference, input.visit.reference)}
    ${row(labels.project, `${input.projectName} (${input.projectCode})`)}
    ${row(labels.company, input.tenantName)}
    ${row(labels.visitDate, input.visit.visitDate)}
    ${row(labels.status, input.visit.status)}
    ${row(labels.purpose, input.visit.purpose)}
    ${row(labels.weather, input.visit.weather)}
    ${row(labels.generatedAt, input.generatedAt)}
  </table>

  <section>
    <h2>${escapeHtml(labels.attendees)}</h2>
    <ul>${attendees}</ul>
  </section>

  ${notes}
  ${section(labels.observations, input.observations, labels)}
  ${section(labels.snags, input.snags, labels)}
  ${photos}

  <footer>
    <span>P01 Chantier · ${escapeHtml(input.generatedAt)}</span>
    <span>${escapeHtml(labels.page)} 1</span>
  </footer>
</body>
</html>`;
}

export function reportFileName(reference: string, generatedAt: Date): string {
  const safeReference = reference.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  const stamp = generatedAt.toISOString().slice(0, 10);
  return `visite-${safeReference.length > 0 ? safeReference : 'rapport'}-${stamp}.pdf`;
}
