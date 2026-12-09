import api, { route } from '@forge/api';
import { buildAttestationAdf, evaluateComplianceControl } from './complianceEngine';

const ISSUE_FIELDS = [
  'summary',
  'status',
  'priority',
  'assignee',
  'description',
  'comment',
  'updated',
  'labels',
  'project',
].join(',');

async function jiraFetch(pathRoute, options = {}) {
  let res = await api.asUser().requestJira(pathRoute, options);
  if (res.status === 401 || res.status === 403) {
    res = await api.asApp().requestJira(pathRoute, options);
  }
  return res;
}

export async function fetchControlIssue(issueKey) {
  const res = await jiraFetch(route`/rest/api/3/issue/${issueKey}?fields=${ISSUE_FIELDS}`);
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`Failed to fetch ${issueKey} (${res.status}): ${msg}`);
  }
  return res.json();
}

export async function inspectControl(issueKey) {
  const issue = await fetchControlIssue(issueKey);
  return evaluateComplianceControl(issue);
}

export async function fetchProjects() {
  const res = await jiraFetch(route`/rest/api/3/project/search?maxResults=25`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.values || []).map((p) => ({
    key: p.key,
    name: p.name,
  }));
}

export async function fetchConfluenceSpaces() {
  try {
    const res = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?limit=10`);
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || []).map((s) => ({
      id: s.id,
      key: s.key,
      name: s.name,
    }));
  } catch {
    return [];
  }
}

export async function getComplianceVault(projectKey = '') {
  const jql = projectKey
    ? `project = "${projectKey}" ORDER BY updated DESC`
    : 'updated >= -365d ORDER BY updated DESC';

  const [projects, searchRes, spaces] = await Promise.all([
    fetchProjects(),
    jiraFetch(route`/rest/api/3/search/jql?jql=${jql}&maxResults=30&fields=${ISSUE_FIELDS}`),
    fetchConfluenceSpaces(),
  ]);

  if (!searchRes.ok) {
    const msg = await searchRes.text();
    throw new Error(`Jira search failed (${searchRes.status}): ${msg}`);
  }

  const searchData = await searchRes.json();
  const issues = Array.isArray(searchData.issues) ? searchData.issues : [];
  const evaluations = issues.map(evaluateComplianceControl);

  const total = evaluations.length;
  const compliantCount = evaluations.filter((e) => e.tier === 'COMPLIANT').length;
  const partialCount = evaluations.filter((e) => e.tier === 'PARTIAL').length;
  const gapCount = evaluations.filter((e) => e.tier === 'AUDIT_GAP').length;
  const avgScore = total
    ? Math.round(evaluations.reduce((s, e) => s + e.score, 0) / total)
    : 0;

  return {
    projectKey: projectKey || 'ALL',
    projects,
    spaces,
    stats: {
      total,
      avgScore,
      compliantCount,
      partialCount,
      gapCount,
    },
    evaluations,
  };
}

export async function recordAttestation(issueKey, actionType = 'ATTEST', note = '') {
  const issue = await fetchControlIssue(issueKey);
  const evaluation = evaluateComplianceControl(issue);
  const payload = buildAttestationAdf(evaluation, actionType, note);

  const commentRes = await jiraFetch(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!commentRes.ok) {
    const msg = await commentRes.text();
    throw new Error(`Failed to post attestation (${commentRes.status}): ${msg}`);
  }

  const targetLabel = actionType === 'ATTEST' ? 'complyvault-attested' : 'complyvault-gap';
  const existing = Array.isArray(issue.fields?.labels) ? issue.fields.labels : [];
  const nextLabels = [...existing.filter((l) => !l.startsWith('complyvault-')), targetLabel];

  await jiraFetch(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: { labels: nextLabels } }),
  });

  const updated = await inspectControl(issueKey);
  return {
    ok: true,
    appliedLabel: targetLabel,
    evaluation: updated,
  };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function publishAuditDossier(spaceId, projectKey = '') {
  const vault = await getComplianceVault(projectKey);
  const { stats, evaluations } = vault;

  const rowsHtml = evaluations
    .map(
      (ev) =>
        `<tr><td><strong>${escapeHtml(ev.key)}</strong></td><td>${escapeHtml(ev.framework)}</td><td><code>${escapeHtml(ev.evidenceHash)}</code></td><td>${ev.score}/100</td><td>${escapeHtml(ev.tier)}</td><td>${escapeHtml(ev.gapActions[0] || 'Control verified')}</td></tr>`
    )
    .join('');

  const bodyHtml = `
    <h2>ComplyVault Industry Audit Dossier (${escapeHtml(vault.projectKey)})</h2>
    <p><strong>Average Compliance Score:</strong> ${stats.avgScore}/100 | <strong>Compliant:</strong> ${stats.compliantCount} | <strong>Partial:</strong> ${stats.partialCount} | <strong>Audit Gaps:</strong> ${stats.gapCount}</p>
    <table>
      <thead>
        <tr><th>Control Key</th><th>Framework</th><th>Evidence SHA-256</th><th>Score</th><th>Status</th><th>Remediation / Note</th></tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;

  const title = `ComplyVault Audit Dossier - ${vault.projectKey} (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`;

  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      spaceId,
      status: 'current',
      title,
      body: {
        representation: 'storage',
        value: bodyHtml,
      },
    }),
  });

  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`Failed to publish Audit Dossier (${res.status}): ${msg}`);
  }

  const page = await res.json();
  return {
    ok: true,
    pageId: page.id,
    title: page.title,
  };
}
