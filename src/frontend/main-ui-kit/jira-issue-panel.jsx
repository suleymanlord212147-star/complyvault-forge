import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  Inline,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

function getTierAppearance(tier) {
  if (tier === 'COMPLIANT') return 'success';
  if (tier === 'PARTIAL') return 'moved';
  return 'removed';
}

function getTierLabel(tier) {
  if (tier === 'COMPLIANT') return 'COMPLIANT';
  if (tier === 'PARTIAL') return 'PARTIAL EVIDENCE';
  return 'AUDIT GAP';
}

const ComplianceIssuePanel = () => {
  const [evaluation, setEvaluation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [banner, setBanner] = useState(null);
  const [error, setError] = useState('');

  const loadControl = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await invoke('inspectControl');
      setEvaluation(data);
    } catch (err) {
      setError(err?.message || 'Failed to inspect compliance control.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadControl();
  }, []);

  const handleAttest = async (actionType, label) => {
    setBusyAction(actionType);
    setBanner(null);
    setError('');
    try {
      const res = await invoke('recordAttestation', { actionType });
      if (res?.evaluation) setEvaluation(res.evaluation);
      setBanner({
        appearance: actionType === 'ATTEST' ? 'success' : 'warning',
        title: `${label} recorded`,
        text: `Applied "${res.appliedLabel}" · Evidence SHA-256: ${res.evaluation?.evidenceHash}`,
      });
    } catch (err) {
      setError(err?.message || 'Failed to record compliance attestation.');
    } finally {
      setBusyAction('');
    }
  };

  if (loading && !evaluation) {
    return (
      <Box padding="space.200">
        <Inline space="space.100" alignBlock="center">
          <Spinner size="medium" />
          <Text>Inspecting regulatory controls &amp; computing SHA-256 evidence hash...</Text>
        </Inline>
      </Box>
    );
  }

  return (
    <Box padding="space.150">
      <Stack space="space.150">
        {error ? (
          <SectionMessage appearance="error" title="Compliance Audit Error">
            <Text>{error}</Text>
          </SectionMessage>
        ) : null}

        {banner ? (
          <SectionMessage appearance={banner.appearance} title={banner.title}>
            <Text>{banner.text}</Text>
          </SectionMessage>
        ) : null}

        {evaluation ? (
          <>
            <Inline spread="space-between" alignBlock="center">
              <Stack space="space.050">
                <Heading as="h3">
                  Compliance Score: {evaluation.score}/100
                </Heading>
                <Text>
                  {evaluation.framework} · Evidence SHA-256: {evaluation.evidenceHash}
                </Text>
              </Stack>
              <Lozenge appearance={getTierAppearance(evaluation.tier)} isBold>
                {getTierLabel(evaluation.tier)}
              </Lozenge>
            </Inline>

            <ProgressBar
              value={Math.max(0, Math.min(1, evaluation.score / 100))}
              appearance={evaluation.tier === 'COMPLIANT' ? 'success' : 'default'}
              ariaLabel="Compliance Score"
            />

            <Stack space="space.075">
              <Heading as="h4">6-Control Evidence Verification</Heading>
              {evaluation.controls.map((c) => (
                <Box
                  key={c.id}
                  padding="space.100"
                  backgroundColor="color.background.neutral"
                >
                  <Inline spread="space-between" alignBlock="center">
                    <Stack space="space.025">
                      <Text>{c.label}</Text>
                      <Text>{c.detail}</Text>
                    </Stack>
                    <Inline space="space.100" alignBlock="center">
                      <Text>
                        {c.points}/{c.maxPoints}
                      </Text>
                      <Lozenge appearance={c.passed ? 'success' : 'removed'}>
                        {c.passed ? 'VERIFIED' : 'GAP'}
                      </Lozenge>
                    </Inline>
                  </Inline>
                </Box>
              ))}
            </Stack>

            {evaluation.gapActions.length > 0 ? (
              <SectionMessage
                appearance={evaluation.tier === 'AUDIT_GAP' ? 'error' : 'warning'}
                title="Required Evidence & Remediation"
              >
                <Stack space="space.050">
                  {evaluation.gapActions.map((act, idx) => (
                    <Text key={idx}>• {act}</Text>
                  ))}
                </Stack>
              </SectionMessage>
            ) : (
              <SectionMessage appearance="success" title="Control Attested & Audit-Ready">
                <Text>
                  All 6 regulatory controls verified with cryptographic evidence hash {evaluation.evidenceHash}.
                </Text>
              </SectionMessage>
            )}

            <Inline space="space.100" shouldWrap>
              <Button
                appearance="primary"
                isDisabled={Boolean(busyAction)}
                onClick={() => handleAttest('ATTEST', 'Officer Attestation')}
              >
                {busyAction === 'ATTEST' ? 'Signing...' : 'Sign Control Attestation'}
              </Button>
              <Button
                appearance="warning"
                isDisabled={Boolean(busyAction)}
                onClick={() => handleAttest('GAP', 'Audit Gap Flag')}
              >
                {busyAction === 'GAP' ? 'Flagging...' : 'Flag Audit Gap'}
              </Button>
              <Button
                appearance="subtle"
                isDisabled={Boolean(busyAction) || loading}
                onClick={loadControl}
              >
                Re-scan
              </Button>
            </Inline>
          </>
        ) : null}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <ComplianceIssuePanel />
  </React.StrictMode>
);
