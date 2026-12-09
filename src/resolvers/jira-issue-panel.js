import Resolver from '@forge/resolver';
import { inspectControl, recordAttestation } from '../lib/complianceService';

const resolver = new Resolver();

resolver.define('inspectControl', async (req) => {
  const issueKey = req.payload?.issueKey || req.context?.extension?.issue?.key;
  if (!issueKey) throw new Error('Issue key not found in context.');
  return inspectControl(issueKey);
});

resolver.define('recordAttestation', async (req) => {
  const issueKey = req.payload?.issueKey || req.context?.extension?.issue?.key;
  const actionType = req.payload?.actionType || 'ATTEST';
  const note = req.payload?.note || '';
  if (!issueKey) throw new Error('Issue key not found in context.');
  return recordAttestation(issueKey, actionType, note);
});

export const handler = resolver.getDefinitions();
