import Resolver from '@forge/resolver';
import {
  getComplianceVault,
  publishAuditDossier,
  recordAttestation,
} from '../lib/complianceService';

const resolver = new Resolver();

resolver.define('getComplianceVault', async (req) => {
  const projectKey = req.payload?.projectKey || '';
  return getComplianceVault(projectKey);
});

resolver.define('attestVaultControl', async (req) => {
  const { issueKey, actionType, note } = req.payload || {};
  if (!issueKey) throw new Error('issueKey is required.');
  return recordAttestation(issueKey, actionType || 'ATTEST', note || '');
});

resolver.define('publishAuditDossier', async (req) => {
  const { spaceId, projectKey } = req.payload || {};
  if (!spaceId) throw new Error('spaceId is required.');
  return publishAuditDossier(spaceId, projectKey || '');
});

export const handler = resolver.getDefinitions();
