const acronyms = new Map(
  `4G 5G AAA ABAC AI API BIA CCTV CD CDN CI CMM COTS CVE DAC DAST DR DRP DSA HPC HVAC IaaS IAST IDE IDPS IDS IoT IP IPS IPsec IPv4 IPv6 IT KEM KPI KRI LDAP MAC MFA ML MTD NFC OAuth OIDC OSI PaaS PUF QoS RBAC RPO RTO SaaS SAML SAMM SAST SCA SDLC SDN SIEM SLA SLH SSH SSO TCP TLS UEBA VLAN VPC VPN VRF Wi-Fi`
    .split(' ')
    .map((word) => [word.toLowerCase().replace('-', ''), word]),
);
const small = new Set(['a', 'and', 'as', 'at', 'by', 'in', 'of', 'on', 'or', 'the', 'to']);
/** Curriculum labels are title-cased from IDs; show acronyms and names as people write them. */
export function conceptName(label: string) {
  return label
    .split(' ')
    .map((word, i) => {
      const key = word.toLowerCase();
      if (i && small.has(key)) return key;
      return acronyms.get(key) || word;
    })
    .join(' ');
}
