import React, { useEffect, useMemo, useState } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  DynamicTable,
  Heading,
  Inline,
  Lozenge,
  ProgressBar,
  SectionMessage,
  Select,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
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
  if (tier === 'PARTIAL') return 'PARTIAL';
  return 'AUDIT GAP';
}

const ComplianceVaultHub = () => {
  const [vault, setVault] = useState(null);
  const [selectedProject, setSelectedProject] = useState('');
  const [selectedSpace, setSelectedSpace] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [banner, setBanner] = useState(null);
  const [error, setError] = useState('');

  const loadVault = async (projectKey = selectedProject) => {
    setLoading(true);
    setError('');
    try {
      const data = await invoke('getComplianceVault', { projectKey });
      setVault(data);
      if (!selectedSpace && data?.spaces?.length > 0) {
        setSelectedSpace(data.spaces[0].id);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load ComplyVault.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVault('');
  }, []);

  const projectOptions = useMemo(() => {
    const base = [{ label: 'All Regulated Projects', value: '' }];
    if (!vault?.projects) return base;
    return [
      ...base,
      ...vault.projects.map((p) => ({
        label: `${p.name} (${p.key})`,
        value: p.key,
      })),
    ];
  }, [vault]);

  const spaceOptions = useMemo(() => {
    if (!vault?.spaces) return [];
    return vault.spaces.map((s) => ({
      label: `${s.name} (${s.key})`,
      value: s.id,
    }));
  }, [vault]);

  const handleAttestRow = async (issueKey) => {
    setBusyKey(issueKey);
    setBanner(null);
    setError('');
    try {
      const res = await invoke('attestVaultControl', {
        issueKey,
        actionType: 'ATTEST',
        note: 'Attested from ComplyVault Industry Audit Hub',
      });
      setBanner({
        appearance: 'success',
        title: `Attested ${issueKey}`,
        text: `Evidence SHA-256: ${res.evaluation?.evidenceHash} · Score: ${res.evaluation?.score}/100`,
      });
      await loadVault(selectedProject);
    } catch (err) {
      setError(err?.message || `Failed to attest ${issueKey}`);
    } finally {
      setBusyKey('');
    }
  };

  const handlePublishDossier = async () => {
    if (!selectedSpace) {
      setError('Select a Confluence space first.');
      return;
    }
    setPublishing(true);
    setBanner(null);
    setError('');
    try {
      const res = await invoke('publishAuditDossier', {
        spaceId: selectedSpace,
        projectKey: selectedProject,
      });
      setBanner({
        appearance: 'success',
        title: 'Confluence Audit Dossier Published',
        text: `Created page "${res.title}" (Page ID: ${res.pageId}).`,
      });
    } catch (err) {
      setError(err?.message || 'Failed to publish Audit Dossier.');
    } finally {
      setPublishing(false);
    }
  };

  const tableHead = {
    cells: [
      { key: 'key', content: 'Key', isSortable: true },
      { key: 'framework', content: 'Industry Framework' },
      { key: 'hash', content: 'Evidence SHA-256' },
      { key: 'summary', content: 'Control Description' },
      { key: 'score', content: 'Score', isSortable: true },
      { key: 'status', content: 'Audit Status' },
      { key: 'action', content: 'Next Remediation' },
      { key: 'btn', content: 'Sign-Off' },
    ],
  };

  const buildRows = (items) =>
    items.map((ev) => ({
      key: ev.key,
      cells: [
        { key: 'key', content: <Text>{ev.key}</Text> },
        { key: 'framework', content: <Lozenge>{ev.framework}</Lozenge> },
        { key: 'hash', content: <Text>{ev.evidenceHash}</Text> },
        { key: 'summary', content: <Text>{ev.summary}</Text> },
        { key: 'score', content: <Text>{ev.score}/100</Text> },
        {
          key: 'status',
          content: (
            <Lozenge appearance={getTierAppearance(ev.tier)} isBold>
              {getTierLabel(ev.tier)}
            </Lozenge>
          ),
        },
        { key: 'action', content: <Text>{ev.gapActions[0] || 'Verified'}</Text> },
        {
          key: 'btn',
          content: (
            <Button
              appearance="subtle"
              isDisabled={busyKey === ev.key}
              onClick={() => handleAttestRow(ev.key)}
            >
              {busyKey === ev.key ? 'Signing...' : 'Attest'}
            </Button>
          ),
        },
      ],
    }));

  const allItems = vault?.evaluations || [];
  const gapItems = allItems.filter((e) => e.tier !== 'COMPLIANT');
  const stats = vault?.stats || {
    total: 0,
    avgScore: 0,
    compliantCount: 0,
    partialCount: 0,
    gapCount: 0,
  };

  return (
    <Box padding="space.300">
      <Stack space="space.250">
        <Inline spread="space-between" alignBlock="center">
          <Stack space="space.050">
            <Heading as="h1">ComplyVault — Regulated Industry Audit Vault</Heading>
            <Text>
              Automated HIPAA, PCI-DSS / SOC 2 &amp; ISO 27001 / NERC-CIP evidence verification, SHA-256 attestation &amp; Confluence dossiers.
            </Text>
          </Stack>
          <Inline space="space.150" alignBlock="center">
            <Box>
              <Select
                options={projectOptions}
                value={projectOptions.find((o) => o.value === selectedProject) || projectOptions[0]}
                onChange={(opt) => {
                  const val = opt?.value || '';
                  setSelectedProject(val);
                  loadVault(val);
                }}
                placeholder="Filter by project"
              />
            </Box>
            <Button appearance="primary" isDisabled={loading} onClick={() => loadVault(selectedProject)}>
              {loading ? 'Scanning...' : 'Refresh Vault'}
            </Button>
          </Inline>
        </Inline>

        {error ? (
          <SectionMessage appearance="error" title="Error">
            <Text>{error}</Text>
          </SectionMessage>
        ) : null}

        {banner ? (
          <SectionMessage appearance={banner.appearance} title={banner.title}>
            <Text>{banner.text}</Text>
          </SectionMessage>
        ) : null}

        {loading && !vault ? (
          <Inline space="space.100" alignBlock="center">
            <Spinner size="large" />
            <Text>Scanning industry regulatory controls &amp; evidence hashes...</Text>
          </Inline>
        ) : (
          <>
            <Inline space="space.200" shouldWrap>
              <Box padding="space.200" backgroundColor="color.background.neutral">
                <Stack space="space.050">
                  <Text>Audit Readiness</Text>
                  <Heading as="h2">{stats.avgScore}/100</Heading>
                  <ProgressBar
                    value={Math.max(0, Math.min(1, stats.avgScore / 100))}
                    appearance={stats.avgScore >= 80 ? 'success' : 'default'}
                    ariaLabel="Average compliance score"
                  />
                </Stack>
              </Box>
              <Box padding="space.200" backgroundColor="color.background.neutral">
                <Stack space="space.050">
                  <Text>Compliant Controls</Text>
                  <Heading as="h2">{stats.compliantCount}</Heading>
                  <Lozenge appearance="success">VERIFIED (&ge;80)</Lozenge>
                </Stack>
              </Box>
              <Box padding="space.200" backgroundColor="color.background.neutral">
                <Stack space="space.050">
                  <Text>Partial Evidence</Text>
                  <Heading as="h2">{stats.partialCount}</Heading>
                  <Lozenge appearance="moved">NEEDS EVIDENCE</Lozenge>
                </Stack>
              </Box>
              <Box padding="space.200" backgroundColor="color.background.neutral">
                <Stack space="space.050">
                  <Text>Audit Gaps</Text>
                  <Heading as="h2">{stats.gapCount}</Heading>
                  <Lozenge appearance="removed">NON-COMPLIANT</Lozenge>
                </Stack>
              </Box>
            </Inline>

            <Tabs id="complyvault-tabs">
              <TabList>
                <Tab>All Regulated Controls ({allItems.length})</Tab>
                <Tab>Open Audit Gaps ({gapItems.length})</Tab>
                <Tab>Confluence Audit Dossier &amp; Rovo / MCP</Tab>
              </TabList>

              <TabPanel>
                <Box paddingBlockStart="space.200">
                  <DynamicTable
                    head={tableHead}
                    rows={buildRows(allItems)}
                    rowsPerPage={10}
                    emptyView={<Text>No compliance controls found in this scope.</Text>}
                  />
                </Box>
              </TabPanel>

              <TabPanel>
                <Box paddingBlockStart="space.200">
                  <DynamicTable
                    head={tableHead}
                    rows={buildRows(gapItems)}
                    rowsPerPage={10}
                    emptyView={<Text>Zero audit gaps detected — 100% compliant!</Text>}
                  />
                </Box>
              </TabPanel>

              <TabPanel>
                <Box paddingBlockStart="space.200">
                  <Stack space="space.200">
                    <Box padding="space.200" backgroundColor="color.background.neutral">
                      <Stack space="space.150">
                        <Heading as="h3">Publish Official Audit Dossier to Confluence</Heading>
                        <Text>
                          Export SHA-256 evidence hashes, regulatory frameworks (HIPAA, PCI-DSS/SOC 2, ISO 27001), and remediation gaps into an auditor-ready Confluence page.
                        </Text>
                        {spaceOptions.length > 0 ? (
                          <Inline space="space.150" alignBlock="center">
                            <Box>
                              <Select
                                options={spaceOptions}
                                value={spaceOptions.find((s) => s.value === selectedSpace) || spaceOptions[0]}
                                onChange={(opt) => setSelectedSpace(opt?.value || '')}
                                placeholder="Select Confluence space"
                              />
                            </Box>
                            <Button
                              appearance="primary"
                              isDisabled={publishing}
                              onClick={handlePublishDossier}
                            >
                              {publishing ? 'Publishing...' : 'Publish Audit Dossier'}
                            </Button>
                          </Inline>
                        ) : (
                          <Text>No Confluence spaces detected on this site.</Text>
                        )}
                      </Stack>
                    </Box>

                    <SectionMessage appearance="information" title="ComplyVault Audit Officer (Rovo Agent + Atlassian MCP)">
                      <Text>
                        Regulated teams can query the "ComplyVault Audit Officer" Rovo Agent or connect MCP clients to inspect HIPAA / PCI-DSS / ISO 27001 controls and sign attestations without external data egress.
                      </Text>
                    </SectionMessage>
                  </Stack>
                </Box>
              </TabPanel>
            </Tabs>
          </>
        )}
      </Stack>
    </Box>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <ComplianceVaultHub />
  </React.StrictMode>
);
