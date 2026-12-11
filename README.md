# ComplyVault — Regulated Industry Evidence Vault & Audit Officer for Jira & Confluence

**Codegeist 2026 Submission (`Apps for Specialized Industries` + `Best App with Atlassian MCP` / `Best Agents`)**

ComplyVault empowers **Healthcare (HIPAA)**, **FinTech (PCI-DSS / SOC 2)**, and **Critical Infrastructure (ISO 27001 / NERC-CIP)** teams inside Jira & Confluence with automated 6-control evidence verification, cryptographic **SHA-256 evidence fingerprints**, one-click officer attestations, **Confluence Audit Dossier** publishing, and the **`ComplyVault Audit Officer`** Rovo Agent + Atlassian MCP server.

## Architecture
- **Runs on Atlassian (`nodejs24.x`):** Sensitive healthcare/financial compliance data never leaves Atlassian Cloud.
- **Jira Issue Panel (`ComplyVault Evidence Check`):** Evaluates Encryption, Access/MFA, Immutable Audit Trail, Retention, Incident Drills & Attestation (`0–100`), computes a deterministic `SHA-256` evidence hash, and signs `complyvault-attested` / `complyvault-gap` stamps.
- **Jira Global Page (`ComplyVault Audit Vault`):** Portfolio compliance matrix with one-click Confluence **Audit Dossier** export (`/wiki/api/v2/pages`).
- **Rovo Agent + Atlassian MCP (`rovo:agent`, `rovo:mcp`):** Conversational & MCP-accessible compliance auditing.

## Build & Deploy (Atlassian Forge)
```bash
npm install
forge login
forge register
forge deploy -e production
forge install -e production -s <your-site>.atlassian.net -p jira
forge install -e production -s <your-site>.atlassian.net -p confluence
```

## License
Released under the [MIT License](LICENSE).
