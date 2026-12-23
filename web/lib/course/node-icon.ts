/** One small pictogram vocabulary, chosen from an entity's authored label. */
const rules = [
  ['key', /\b(keys?|signing|crypto\w*|cipher|encrypt\w*|hsm|secret)\b/],
  ['certificate', /\b(certificates?|pki|ca|signature|signed|attestation|provenance)\b/],
  ['attacker', /\b(attack\w*|adversary|malicious|ransomware|malware|abuse|stolen|threat|compromise\w*|intruder|disturbance|exploit\w*)\b/],
  ['flame', /\b(fire|smoke|flood|suppression)\b/],
  ['clock', /\b(rto|rpo|mtd|timeline|deadline|time\w*|window|schedule|expir\w+|clock|retention|interval\w*|snapshot|interruption)\b/],
  ['scale', /\b(legal|law|regulat\w*|jurisdiction\w*|privacy|contract\w*|obligation\w*|ethic\w*|court|counsel)\b/],
  ['restore', /\b(recover\w*|restor\w*|backups?|dr(?!\.)|alternate|failover|continuity|rollback)\b/],
  ['bell', /\b(alerts?|incident|alarm|detect\w*|siem|triage|notif\w*|escalat\w*)\b/],
  ['bug', /\b(vulnerab\w*|patch\w*|flaw|defect|bug|weakness)\b/],
  ['network', /\b(network\w*|vpn|routing|router|dns|segment\w*|zone|wireless|wi-fi|subnet|switch|lan|peer|channel|link|session|tls)\b/],
  ['wall', /\b(firewall|gateway|boundary|perimeter|proxy|enforcement|pep|broker|barrier)\b/],
  ['cloud', /\b(cloud|saas|tenant|serverless|provider)\b/],
  ['factory', /\b(industrial|plc|sensor|actuator|firmware|embedded|scada|hvac|controller)\b/],
  ['device', /\b(devices?|laptop|endpoint|workstation|phone|mobile|browser|console)\b/],
  ['person', /\b(users?|people|person\w*|employee|staff|worker\w*|workforce|administrator|admin|customer|clinician|visitor|contractor|rider|sponsor|publisher|manager|team|operator|researcher|client|subject|recipient|traveler|engineer|president|reviewer|author)\b/],
  ['identity', /\b(identity|identities|identification|authenticat\w*|mfa|credential\w*|account|token|login|idp|assertion)\b/],
  ['risk', /\b(risks?|hazard|impact|consequence|failure|outage|loss|harm|exposure|missing|disruption)\b/],
  ['database', /\b(data\w*|database|store|storage|records?|repository|dataset|cache|copy|copies|archive|media)\b/],
  ['server', /\b(servers?|hosts?|hypervisor|workload|services?|virtual|container|cluster|compute|hardware|platform|kernel|processor|image)\b/],
  ['code', /\b(code|software|application|app|api|build|pipeline|function|compiler|library|dependenc\w*|package|release|artifact|deploy\w*|parser|input)\b/],
  ['log', /\b(logs?|logging|telemetry|events?|audit\w*|monitor\w*|trace|observation)\b/],
  ['evidence', /\b(evidence|proof|finding\w*|report|assurance|result\w*|measure\w*|metric\w*|observed)\b/],
  ['test', /\b(tests?|testing|exercise|valid\w*|verif\w*|assess\w*|review|inspection|retest|acceptance|check\w*|sampl\w*)\b/],
  ['door', /\b(doors?|entry|exit|egress|lobby|badge|gate|entrance|access)\b/],
  ['building', /\b(site|facility|building|room|office|physical|warehouse|center)\b/],
  ['package', /\b(assets?|supplier|vendor|supply|acquired|product|partner|third|inventory|equipment|component)\b/],
  ['message', /\b(requests?|message\w*|query|payload|invoice|ticket|communications?|transaction|command|ciphertexts?|plaintext)\b/],
  ['money', /\b(payment|cost|budget|business|bank|purchase|value|mission)\b/],
  ['decision', /\b(decisions?|choice|choose|criteri\w*|option\w*|priorit\w*|select\w*|disposition|exception|conclusion|condition\w*)\b/],
  ['policy', /\b(polic\w*|standard|procedure|rules?|requirement\w*|baseline|plan|charter|document\w*|guideline|classif\w*|objective|scope|agreement)\b/],
  ['approve', /\b(owner|authori[sz]\w*|approv\w*|authority|accountab\w*|governance|board|executive|permission|role|steward)\b/],
  ['change', /\b(change\w*|update\w*|configur\w*|maintenance|migration|remediat\w*|transition|lifecycle|replacement)\b/],
  ['control', /\b(controls?|safeguard|protect\w*|defen[cs]e|security|safe\w*|compensating|treatment|response)\b/],
] as const;
export type NodeIconName = (typeof rules)[number][0] | 'node';
export function nodeIcon(label: string): NodeIconName {
  const text = label.toLowerCase();
  // English labels put the head noun last, so the latest match names the thing.
  let found: NodeIconName = 'node',
    position = -1;
  for (const [name, pattern] of rules) {
    const match = [...text.matchAll(new RegExp(pattern, 'g'))].at(-1);
    if (match && match.index > position) {
      position = match.index;
      found = name;
    }
  }
  return found;
}
