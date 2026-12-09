import crypto from 'crypto';

/**
 * ComplyVault Industry Regulatory & Evidence Engine
 * Supports Healthcare (HIPAA), FinTech (PCI-DSS / SOC 2), and Critical Infrastructure (ISO 27001 / NERC-CIP).
 */

const FRAMEWORKS = {
  'Healthcare (HIPAA)': ['hipaa', 'phi', 'ehr', 'patient', 'clinical', 'fhir', 'hl7', 'baa'],
  'FinTech (PCI-DSS / SOC 2)': ['pci', 'cardholder', 'soc2', 'soc 2', 'aml', 'kyc', 'ledger', 'swift', 'payment'],
  'Critical Infra (ISO 27001 / NERC-CIP)': ['iso 27001', 'iso27001', 'nerc', 'scada', 'substation', 'ot ', 'plant', 'grid'],
};

const CONTROL_CHECKS = [
  {
    id: 'encryption',
    label: 'Cryptographic Data Protection',
    weight: 20,
    keywords: ['aes-256', 'aes256', 'tls', 'kms', 'encrypted', 'encryption', 'hsm', 'key rotation'],
    gapAction: 'Document encryption-at-rest (AES-256/KMS) and TLS 1.3 in-transit controls.',
  },
  {
    id: 'access',
    label: 'Least-Privilege Access & MFA',
    weight: 20,
    keywords: ['rbac', 'mfa', 'sso', 'iam', 'least privilege', 'access review', 'zero trust'],
    gapAction: 'Verify RBAC, MFA enforcement, and quarterly access review evidence.',
  },
  {
    id: 'audit_log',
    label: 'Immutable Audit Trail & SIEM',
    weight: 20,
    keywords: ['audit log', 'immutable', 'siem', 'worm', 'cloudtrail', 'tamper', 'logging'],
    gapAction: 'Attach immutable audit log retention / SIEM forwarding verification.',
  },
  {
    id: 'retention',
    label: 'Retention & Secure Disposal',
    weight: 15,
    keywords: ['retention', 'purge', 'disposal', 'backup', 'archive', '7-year', '6-year'],
    gapAction: 'Specify regulated data retention and cryptographic disposal policy.',
  },
  {
    id: 'incident',
    label: 'Incident Drill & Breach Response',
    weight: 15,
    keywords: ['drill', 'tabletop', 'incident', 'breach', 'runbook', 'rto', 'rpo', 'failover'],
    gapAction: 'Record tabletop incident drill or breach notification SLA.',
  },
];

export function adfToPlainText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToPlainText).join(' ');
  let text = typeof node.text === 'string' ? node.text : '';
  if (Array.isArray(node.content)) {
    const child = node.content.map(adfToPlainText).join(' ');
    text += (text ? ' ' : '') + child;
  }
  return text.replace(/\s+/g, ' ').trim();
}

function detectFramework(textLower) {
  for (const [fw, kws] of Object.entries(FRAMEWORKS)) {
    if (kws.some((kw) => textLower.includes(kw))) return fw;
  }
  return 'FinTech (PCI-DSS / SOC 2)';
}

export function evaluateComplianceControl(issue) {
  const fields = issue?.fields || {};
  const key = issue?.key || 'COMP-0';
  const summary = fields.summary || 'Untitled Compliance Control';
  const statusName = fields.status?.name || 'Open';
  const assigneeName = fields.assignee?.displayName || 'Unassigned';
  const projectKey = fields.project?.key || key.split('-')[0];
  const labels = Array.isArray(fields.labels) ? fields.labels : [];

  const descText = adfToPlainText(fields.description);
  const comments = Array.isArray(fields.comment?.comments) ? fields.comment.comments : [];
  const commentsText = comments.map((c) => adfToPlainText(c.body)).join(' ');
  const combined = `${summary} ${descText} ${commentsText}`;
  const combinedLower = combined.toLowerCase();

  const framework = detectFramework(combinedLower);
  const isAttested =
    labels.includes('complyvault-attested') || combinedLower.includes('[complyvault: control attested]');
  const hasGapFlag =
    labels.includes('complyvault-gap') || combinedLower.includes('[complyvault: audit gap]');

  const controls = [];
  const gapActions = [];

  for (const chk of CONTROL_CHECKS) {
    const matched = chk.keywords.filter((kw) => combinedLower.includes(kw));
    const passed = matched.length > 0;
    controls.push({
      id: chk.id,
      label: chk.label,
      passed,
      points: passed ? chk.weight : 0,
      maxPoints: chk.weight,
      detail: passed ? `Verified evidence: ${matched.slice(0, 3).join(', ')}` : chk.gapAction,
    });
    if (!passed) gapActions.push(chk.gapAction);
  }

  // 6th Control: Formal Officer Attestation (10 pts)
  const attestPoints = hasGapFlag ? 0 : isAttested ? 10 : 0;
  controls.push({
    id: 'attestation',
    label: 'Compliance Officer Attestation',
    passed: isAttested && !hasGapFlag,
    points: attestPoints,
    maxPoints: 10,
    detail: hasGapFlag
      ? 'Flagged as Audit Gap — remediation required'
      : isAttested
      ? 'Signed Officer Attestation recorded'
      : 'Awaiting Compliance Officer attestation stamp',
  });
  if (!isAttested && !hasGapFlag) {
    gapActions.push('Record formal Compliance Officer Attestation after reviewing evidence.');
  }

  const score = controls.reduce((sum, c) => sum + c.points, 0);

  let tier = 'AUDIT_GAP';
  if (!hasGapFlag && score >= 80) tier = 'COMPLIANT';
  else if (!hasGapFlag && score >= 50) tier = 'PARTIAL';

  const evidenceHash = crypto
    .createHash('sha256')
    .update(`${key}|${framework}|${score}|${controls.map((c) => `${c.id}:${c.passed}`).join(',')}`)
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();

  return {
    key,
    summary,
    projectKey,
    statusName,
    assigneeName,
    framework,
    isAttested,
    hasGapFlag,
    score,
    tier,
    evidenceHash,
    controls,
    gapActions,
    evaluatedAt: new Date().toISOString(),
  };
}

export function buildAttestationAdf(evaluation, actionType, note = '') {
  const headingText =
    actionType === 'ATTEST'
      ? `[ComplyVault: Control Attested] — ${evaluation.framework} | Score ${evaluation.score}/100 | Evidence SHA-256: ${evaluation.evidenceHash}`
      : `[ComplyVault: Audit Gap] — ${evaluation.framework} | Score ${evaluation.score}/100 | Evidence SHA-256: ${evaluation.evidenceHash}`;

  const bullets = evaluation.controls.map((c) => ({
    type: 'listItem',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: `${c.passed ? '[VERIFIED]' : '[GAP]'} ${c.label} (${c.points}/${c.maxPoints}): `,
            marks: [{ type: 'strong' }],
          },
          { type: 'text', text: c.detail },
        ],
      },
    ],
  }));

  const content = [
    {
      type: 'heading',
      attrs: { level: 3 },
      content: [{ type: 'text', text: headingText }],
    },
    {
      type: 'bulletList',
      content: bullets,
    },
  ];

  if (note) {
    content.push({
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Auditor Note: ', marks: [{ type: 'strong' }] },
        { type: 'text', text: note },
      ],
    });
  }

  return {
    body: {
      type: 'doc',
      version: 1,
      content,
    },
  };
}
