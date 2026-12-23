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
/** Ideas and acronyms that are not a kind of thing, tried only when nothing above fits. */
const ideas = [
  ['bin', /\b(saniti[sz]\w*|destr\w+|dispos\w+|retire\w*|terminat\w+)\b/],
  ['attacker', /\b(misuse|man in the middle|inject\w*|duress|exhaustion)\b/],
  ['identity', /\b(regist\w+|identifiers?|oauth|aaa|radius|director\w+|attributes?|authentic\w*|hash)\b/],
  ['key', /\b(secrets|confidentiality|drm|ssh)\b/],
  ['certificate', /\b(anchor|integrity|clark.wilson|biba)\b/],
  ['clock', /\b(availability|concurrency)\b/],
  ['door', /\b(privileges?|need to know|provisioning|deprovisioning|restricted)\b/],
  ['wall', /\b(isolation|dlp|contain\w*|zero trust|fail secur\w*|vlan|bell.lapadula)\b/],
  ['network', /\b(protocols?|planes?|traffic|connectivity|distributed)\b/],
  ['scale', /\b(interest|diligence|duty|investigations?)\b/],
  ['person', /\b(joiner|roles?|responsibilit\w+|part(?:y|ies)|duties|staffing|sharing)\b/],
  ['evidence', /\b(custody|lessons|effectiveness|disclosure|marking)\b/],
  ['test', /\b(sast|dast|sca|tabletop|walkthrough|corrective)\b/],
  ['bell', /\b(disaster|emergency|false (?:posi|nega)tive|ueba)\b/],
  ['restore', /\b(resilience|tolerance|return|workaround)\b/],
  ['change', /\b(drift|transfer|tuning|devops|devsecops|agile|maturity|follow-up|desired state)\b/],
  ['database', /\b(archiv\w+|objects?)\b/],
  ['code', /\b(cots|open source|encoding|error|ide)\b/],
  ['control', /\b(secure|security)\b/],
  ['building', /\b(sites|crime)\b/],
] as const;
export type NodeIconName =
  | (typeof rules)[number][0]
  | (typeof ideas)[number][0]
  | 'node';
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
  if (found !== 'node') return found;
  return ideas.find(([, pattern]) => pattern.test(text))?.[0] || 'node';
}
