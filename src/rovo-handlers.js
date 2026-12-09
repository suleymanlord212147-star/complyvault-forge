import {
  getComplianceVault,
  inspectControl,
  recordAttestation,
} from './lib/complianceService';

export async function inspectControlAction(payload) {
  const issueKey = payload?.issueKey || payload?.context?.jira?.issueKey;
  if (!issueKey) {
    return { error: 'Please provide a valid Jira issueKey (for example, COMP-1).' };
  }
  return inspectControl(String(issueKey).trim().toUpperCase());
}

export async function auditComplianceVaultAction(payload) {
  const projectKey = payload?.projectKey
    ? String(payload.projectKey).trim().toUpperCase()
    : '';
  const vault = await getComplianceVault(projectKey);
  return {
    projectKey: vault.projectKey,
    stats: vault.stats,
    auditGaps: vault.evaluations
      .filter((e) => e.tier === 'AUDIT_GAP')
      .slice(0, 10)
      .map((e) => ({
        key: e.key,
        framework: e.framework,
        evidenceHash: e.evidenceHash,
        score: e.score,
        gapActions: e.gapActions,
      })),
    compliantControls: vault.evaluations
      .filter((e) => e.tier === 'COMPLIANT')
      .slice(0, 10)
      .map((e) => ({
        key: e.key,
        framework: e.framework,
        evidenceHash: e.evidenceHash,
        score: e.score,
      })),
  };
}

export async function attestControlAction(payload) {
  const issueKey = payload?.issueKey || payload?.context?.jira?.issueKey;
  const actionType = payload?.actionType || 'ATTEST';
  if (!issueKey) {
    return { error: 'Please provide a valid Jira issueKey.' };
  }
  return recordAttestation(
    String(issueKey).trim().toUpperCase(),
    actionType,
    payload?.note || 'Attested via ComplyVault Rovo Audit Officer'
  );
}
