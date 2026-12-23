'use client';
/* eslint-disable jsx-a11y/prefer-tag-over-role -- Inline SVG and count partitions expose authored image semantics; replacing them with img would discard the editable figure. */
/* eslint-disable jsx-a11y/no-noninteractive-tabindex -- Keyboard users must be able to focus and scroll these local figure regions; complete text equivalents follow. */
import { useId } from 'react';
import { SamplingLab, EventTimelineLab } from './course-evidence-labs';
import { authorizationModel, denominatorModel } from '@/lib/course/lab-models';
import type { PolicyFact } from '@/lib/course/lab-models';
import { useMedia } from './use-media';
import type { UnitPosition } from '@/lib/course/learner-state';

/** Narrow screens get these diagrams redrawn upright instead of a sideways scroll. */
const upright = '(max-width: 620px)';
type Props = {
  position: UnitPosition;
  update: (patch: Partial<UnitPosition>) => void;
  /** Settings that act out the changed case wait until it is answered. */
  caseOpen?: boolean;
};
export const hasLab = (id: string) =>
  [
    'd6-o03-process-data',
    'd6-o02-control-testing',
    'd7-o02-logging-architecture-evidence',
    'd5-o04-authorization-mechanisms',
    'd3-o07-implementation-side-channel-attacks',
  ].includes(id);
export function CourseLab({ unitId, ...props }: Props & { unitId: string }) {
  const task = labTasks[unitId];
  return (
    <>
      {task && (
        <dl className="lab-task">
          <div>
            <dt>Try this</dt>
            <dd>{task.try}</dd>
          </div>
          <div>
            <dt>Watch for</dt>
            <dd>{task.watch}</dd>
          </div>
        </dl>
      )}
      <LabFor unitId={unitId} {...props} />
    </>
  );
}
function LabFor({ unitId, ...props }: Props & { unitId: string }) {
  if (unitId === 'd6-o02-control-testing') return <SamplingLab {...props} />;
  if (unitId === 'd7-o02-logging-architecture-evidence') return <EventTimelineLab {...props} />;
  if (unitId === 'd6-o03-process-data') return <DenominatorLab {...props} />;
  if (unitId === 'd5-o04-authorization-mechanisms')
    return <AuthorizationLab {...props} />;
  if (unitId === 'd3-o07-implementation-side-channel-attacks')
    return <SideChannelLab {...props} />;
  return null;
}
/** One concrete experiment, so nobody faces a panel of controls without knowing why. */
const labTasks: Record<string, { try: string; watch: string }> = {
  'd6-o03-process-data': {
    try: 'Switch “Reporting scope” from known-status assets to all 120 assets. Then mark a few unknown assets as unpatched.',
    watch:
      'The assets never change, but the reported percentage does. Which number would you give a manager?',
  },
  'd6-o02-control-testing': {
    try: 'Pick one sampled account and record a failed sign-in challenge for it.',
    watch:
      'See what the sample can now say, and how many accounts nobody has tested at all.',
  },
  'd7-o02-logging-architecture-evidence': {
    try: 'Set the database offset to 0, then back to 240 seconds. Then raise the uncertainty to 40 seconds.',
    watch:
      'The database event moves in time, and its bar gets wider. See when you can still say which event came first, and when you cannot.',
  },
  'd5-o04-authorization-mechanisms': {
    try: 'Set both conditions to “Yes”. Then change only the patient assignment to “No”.',
    watch:
      'The policy service (PDP) decides, and the API (PEP) enforces it. See where the request stops.',
  },
  'd3-o07-implementation-side-channel-attacks': {
    try: 'Switch between the remote, co-resident and physical-access attackers.',
    watch:
      'Each one can observe different signals from the same correct algorithm. Which ones need the attacker to be nearby?',
  },
};
function DenominatorLab({ position, update }: Props) {
  const inputs = position.exploration || {};
  const patched = String(inputs.patched ?? '0'),
    unpatched = String(inputs.unpatched ?? '0'),
    scope = inputs.scope === 'census' ? 'census' : 'known',
    censusKnown = inputs.censusKnown !== false;
  const data = denominatorModel(patched, unpatched, scope, censusKnown);
  const set = (key: string, value: string | boolean) =>
    update({ exploration: { ...inputs, [key]: value } });
  const pct = (n: number) => `${n.toFixed(1)}%`;
  return (
    <section
      className="course-lab denominator-lab"
      aria-label="Explore the denominator"
    >
      <div className="lab-heading">
        <h3>The assets stay. The denominator changes.</h3>
        <p>
          An asset here is one computer, and there are 120 of them. The
          denominator is the number below the line: how many computers the
          percentage is measured against.
        </p>
      </div>
      {data.valid && (
        <>
          <div className="population-label">
            <strong>{data.total} assets in the scenario</strong>
            <span>Shared scale: 0–120 assets</span>
          </div>
          {/* The partition is one graphic; its accessible label carries exact counts. */}
          {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role */}
          <div
            className="population-bar"
            role="img"
            aria-label={`${data.patched} known patched, ${data.unpatched} known unpatched, ${data.unknown} unknown, total 120 assets`}
          >
            <span
              className="population-patched"
              style={{ width: `${data.patched / 1.2}%` }}
            />
            <span
              className="population-unpatched"
              style={{ width: `${data.unpatched / 1.2}%` }}
            />
            <span
              className="population-unknown"
              style={{ width: `${data.unknown / 1.2}%` }}
            />
          </div>
          <dl className="population-legend">
            <div>
              <dt>
                <i className="population-patched" />
                Known patched
              </dt>
              <dd>{data.patched} assets</dd>
            </div>
            <div>
              <dt>
                <i className="population-unpatched" />
                Known unpatched
              </dt>
              <dd>{data.unpatched} assets</dd>
            </div>
            <div>
              <dt>
                <i className="population-unknown" />
                Unknown
              </dt>
              <dd>{data.unknown} assets</dd>
            </div>
          </dl>
        </>
      )}
      <div className="lab-controls">
        <label>
          Reporting scope
          <select value={scope} onChange={(e) => set('scope', e.target.value)}>
            <option value="known">Known-status assets only</option>
            <option value="census">All 120 assets</option>
          </select>
        </label>
        <label className="lab-checkbox">
          <input
            type="checkbox"
            checked={censusKnown}
            onChange={(e) => set('censusKnown', e.target.checked)}
          />
          The list of 120 assets is complete
        </label>
      </div>
      {!data.valid ? (
        <output className="course-notice">{data.error}</output>
      ) : (
        <>
          <output className="population-results">
            <div>
              <h4>
                {scope === 'known'
                  ? 'Known-status report'
                  : 'Verified patched, out of all 120'}
              </h4>
              <strong>
                {data.numerator} / {data.denominator} = {pct(data.rate)}
              </strong>
              <p>
                {scope === 'known'
                  ? `${data.unknown} unknown assets excluded from this denominator.`
                  : data.unknown === 0
                    ? 'Every asset has been checked, so this is the exact patch rate.'
                    : 'The unknown assets are counted below the line. This is the lowest the patch rate can be, not the exact rate.'}
              </p>
            </div>
            <div>
              <h4>Possible patch rate across all assets</h4>
              {censusKnown ? (
                <>
                  <strong>
                    {pct(data.lower!)} – {pct(data.upper!)}
                  </strong>
                  <p>
                    {data.unknown === 0
                      ? 'All statuses are known, so the range becomes one number.'
                      : 'Lower: no unknown assets are patched. Upper: all unknown assets are patched.'}
                  </p>
                </>
              ) : (
                <>
                  <strong>Not established</strong>
                  <p>
                    An incomplete inventory leaves the fleet denominator
                    unknown. These 120 observed assets cannot bound the rate
                    across the whole fleet.
                  </p>
                </>
              )}
            </div>
          </output>
        </>
      )}
      <div className="evidence-inputs">
        <p>
          <strong>Discover evidence</strong> among the 20 originally unknown
          assets. A report filter alone does not change these counts.
        </p>
        <label>
          Verified patched
          <input
            type="number"
            min="0"
            max="20"
            step="1"
            value={patched}
            onChange={(e) => set('patched', e.target.value)}
            inputMode="numeric"
          />
        </label>
        <label>
          Verified unpatched
          <input
            type="number"
            min="0"
            max="20"
            step="1"
            value={unpatched}
            onChange={(e) => set('unpatched', e.target.value)}
            inputMode="numeric"
          />
        </label>
        <button
          onClick={() =>
            update({ exploration: { ...inputs, patched: '0', unpatched: '0' } })
          }
        >
          Reset evidence
        </button>
      </div>
      <p className="lab-limit">
        The range only shows what the unknown assets could change. It says
        nothing about how likely an attack is, or which assets matter most.
      </p>
    </section>
  );
}
type Anchor = 'start' | 'middle' | 'end';
type PolicyDrawing = {
  height: number;
  boundary: [number, number, number, number];
} & Record<'clinician' | 'api' | 'record' | 'policy', [number, number, number]> &
  Record<'request' | 'read' | 'stop' | 'context' | 'answer', string> &
  Record<
    'requestText' | 'readText' | 'stopText' | 'contextText' | 'answerText',
    [number, number, Anchor]
  >;
const widePolicy: PolicyDrawing = {
  height: 96,
  boundary: [620, 36, 236, 176],
  clinician: [28, 80, 188],
  api: [332, 80, 188],
  record: [656, 80, 164],
  policy: [332, 292, 188],
  request: 'M216 124H332',
  requestText: [274, 108, 'middle'],
  read: 'M520 124H656',
  readText: [589, 108, 'middle'],
  stop: 'M520 124H562M562 109V139',
  stopText: [563, 163, 'middle'],
  context: 'M372 176V292',
  contextText: [355, 232, 'end'],
  answer: 'M480 292V176',
  answerText: [500, 239, 'start'],
};
const uprightPolicy: PolicyDrawing = {
  height: 84,
  boundary: [2, 386, 172, 130],
  clinician: [2, 4, 164],
  api: [2, 150, 164],
  record: [12, 420, 152],
  policy: [170, 290, 188],
  request: 'M84 88V150',
  requestText: [96, 124, 'start'],
  read: 'M84 234V420',
  readText: [74, 350, 'end'],
  stop: 'M84 234V292M66 292H102',
  stopText: [84, 316, 'middle'],
  context: 'M166 214H210V290',
  contextText: [222, 264, 'start'],
  answer: 'M342 290V174H166',
  answerText: [254, 164, 'middle'],
};
function AuthorizationLab({ position, update, caseOpen }: Props) {
  const tall = useMedia(upright);
  const uid = useId().replaceAll(':', ''),
    inputs = position.exploration || {};
  const assignment = (
    ['yes', 'no', ...(caseOpen ? ['unknown'] : [])].includes(String(inputs.assignment))
      ? inputs.assignment
      : 'yes'
  ) as PolicyFact;
  const device = (
    ['yes', 'no', ...(caseOpen ? ['unknown'] : [])].includes(String(inputs.device))
      ? inputs.device
      : 'no'
  ) as PolicyFact;
  const result = authorizationModel(assignment, device);
  const set = (key: string, value: string) =>
    update({ exploration: { ...inputs, [key]: value } });
  const at = tall ? uprightPolicy : widePolicy;
  const [bx, by, bw, bh] = at.boundary;
  const boundary = (
    <>
      <rect x={bx} y={by} width={bw} height={bh} rx="12" className="lab-boundary" />
      <text x={bx + bw / 2} y={by + 25} textAnchor="middle" className="lab-small">
        {tall ? 'Protected resource' : 'Protected resource boundary'}
      </text>
    </>
  );
  return (
    <section
      className="course-lab authorization-lab"
      aria-label="Explore current authorization and enforcement"
    >
      <div className="lab-heading">
        <h3>A policy result must reach an enforcement point.</h3>
        <p>
          An authenticated clinician requests <strong>READ R7</strong>. This
          illustrative policy permits only an assigned clinician using a
          compliant device.
        </p>
      </div>
      <div
        className="lab-wide"
        role="region"
        aria-label="Authorization diagram with text equivalent below"
        tabIndex={0}
      >
        {/* SVG image semantics retain the authored title and description. */}
        {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role */}
        <svg
          viewBox={tall ? '0 0 360 520' : '0 0 880 420'}
          role="img"
          aria-labelledby={`${uid}-title ${uid}-desc`}
        >
          <title id={`${uid}-title`}>Request, decision and enforcement</title>
          <desc id={`${uid}-desc`}>
            {result.permit
              ? 'The policy permits the request and the API enforcement point forwards it to R7.'
              : 'The policy denies the request and the API enforcement point stops it before R7.'}{' '}
            The resource remains visible; authentication is already established.
          </desc>
          <defs>
            <marker
              id={`${uid}-arrow`}
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0 0L8 4L0 8Z" fill="currentColor" />
            </marker>
          </defs>
          {boundary}
          {[
            { at: at.clinician, label: 'Clinician', note: 'identity validated' },
            {
              at: at.api,
              label: 'API · PEP',
              note: result.permit ? 'enforces permit' : 'enforces denial',
              active: true,
            },
            {
              at: at.record,
              label: 'Record R7',
              note: result.permit ? 'read reached' : 'not reached',
            },
            { at: at.policy, label: 'Policy · PDP', note: 'assigned AND compliant' },
          ].map(({ at: [x, y, w], label, note, active }) => (
            <g key={label}>
              <rect
                x={x}
                y={y}
                width={w}
                height={at.height}
                rx="8"
                className={active ? 'lab-node active' : 'lab-node'}
              />
              <text x={x + w / 2} y={y + 36} textAnchor="middle" className="lab-label">
                {label}
              </text>
              <text x={x + w / 2} y={y + 64} textAnchor="middle" className="lab-small">
                {note}
              </text>
            </g>
          ))}
          {[
            { d: at.request, text: 'READ R7', x: at.requestText },
            ...(result.permit
              ? [{ d: at.read, text: 'permitted read', x: at.readText }]
              : []),
            { d: at.context, text: 'current context', x: at.contextText },
            {
              d: at.answer,
              text: `${result.decision.toLowerCase()} result`,
              x: at.answerText,
            },
          ].map(({ d, text, x: [x, y, anchor] }) => (
            <g key={text}>
              <path d={d} className="lab-path" markerEnd={`url(#${uid}-arrow)`} />
              <text x={x} y={y} textAnchor={anchor} className="lab-small">
                {text}
              </text>
            </g>
          ))}
          {!result.permit && (
            <>
              <path d={at.stop} className="lab-blocked" />
              <text
                x={at.stopText[0]}
                y={at.stopText[1]}
                textAnchor={at.stopText[2]}
                className="lab-small"
              >
                <tspan>STOP:</tspan>
                <tspan x={at.stopText[0]} dy="18">
                  no read
                </tspan>
              </text>
            </>
          )}
        </svg>
      </div>
      <div className="lab-controls">
        {[
          {
            key: 'assignment',
            label: 'Currently assigned to R7',
            value: assignment,
          },
          { key: 'device', label: 'Current device compliance', value: device },
        ].map((f) => (
          <label key={f.key}>
            {f.label}
            <select
              value={f.value}
              onChange={(e) => set(f.key, e.target.value)}
            >
              <option value="yes">Yes, supported by current evidence</option>
              <option value="no">No</option>
              <option value="unknown" disabled={!caseOpen}>
                {caseOpen
                  ? 'Evidence unknown / missing'
                  : 'Unknown (opens after the changed case)'}
              </option>
            </select>
          </label>
        ))}
      </div>
      <output
        className={`authorization-result ${result.permit ? 'permit' : 'deny'}`}
      >
        <strong>{result.decision} at the API enforcement point.</strong>
        <p>
          {result.reason}{' '}
          {result.permit
            ? 'R7 receives the allowed operation.'
            : 'The request stops before the record. R7 does not receive this read.'}
        </p>
      </output>
      <details>
        <summary>Read the request trace as text</summary>
        <ol>
          <li>The clinician’s identity is already validated.</li>
          <li>
            The API sends the subject, READ action, R7, assignment and device
            evidence to the policy decision point.
          </li>
          <li>
            The PDP returns {result.decision.toLowerCase()} under the stated
            conjunction.
          </li>
          <li>
            The PEP{' '}
            {result.permit
              ? 'forwards the permitted read'
              : 'stops the read before R7'}
            .
          </li>
        </ol>
      </details>
      <p className="lab-limit">
        This is a conceptual transaction, not OAuth/SAML message order or a
        latency model. The diagram covers this API path; alternate paths need
        their own enforcement tests.
      </p>
    </section>
  );
}
function SideChannelLab({ position, update }: Props) {
  const tall = useMedia(upright);
  const uid = useId().replaceAll(':', ''),
    focus = String(position.exploration?.focus || 'remote');
  const notes: Record<
    string,
    { surface: string; question: string; defense: string }
  > = {
    remote: {
      surface: 'Timing and error behavior',
      question:
        'Can repeated requests expose secret-dependent differences under this network and noise model?',
      defense:
        'Test timing and error behavior with realistic inputs. Constant-time techniques address relevant timing paths, not every implementation risk.',
    },
    resident: {
      surface: 'Shared-resource effects',
      question:
        'Can co-resident observation distinguish secret-dependent cache or other shared-resource activity?',
      defense:
        'Inspect sharing and isolation assumptions and measure relevant effects; do not infer a leak just because two workloads share hardware.',
    },
    physical: {
      surface: 'Power / EM and induced disturbance',
      question:
        'Which measurements or disturbances are feasible with this physical access? Observation and fault injection are different actions.',
      defense:
        'Test feasible leakage and fault paths. Fault injection may also have nonphysical forms; the access categories are not exclusive.',
    },
  };
  const note = notes[focus] || notes.remote;
  return (
    <section
      className="course-lab sidechannel-lab"
      aria-label="Explore implementation observation and disturbance"
    >
      <div className="lab-heading">
        <h3>The algorithm’s boundary is not the implementation’s boundary.</h3>
        <p>
          Intended input/output, outward observation and inward disturbance are
          different paths.
        </p>
      </div>
      <div
        className="lab-wide"
        role="region"
        aria-label="Side-channel path diagram with complete text equivalent below"
        tabIndex={0}
      >
        {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role */}
        <svg
          viewBox={tall ? '0 0 360 450' : '0 0 880 460'}
          role="img"
          aria-labelledby={`${uid}-title ${uid}-desc`}
        >
          <title id={`${uid}-title`}>
            Intended interface versus possible implementation paths
          </title>
          <desc id={`${uid}-desc`}>
            Intended input enters the computation and intended output leaves it.
            Possible timing, cache and power observations point outward.
            Possible induced disturbance points inward. No path claims a
            successful attack.
          </desc>
          <defs>
            <marker
              id={`${uid}-arrow`}
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0 0L8 4L0 8Z" fill="currentColor" />
            </marker>
          </defs>
          <rect
            x={tall ? 2 : 224}
            y={tall ? 60 : 28}
            width={tall ? 356 : 430}
            height={tall ? 174 : 220}
            rx="12"
            className="lab-boundary"
          />
          <text x={tall ? 180 : 439} y={tall ? 86 : 56} textAnchor="middle" className="lab-small">
            {tall ? 'Implementation' : 'Implementation boundary · conceptual execution'}
          </text>
          <path
            d={tall ? 'M294 108V8' : 'M26 134H276M600 134H852'}
            className="lab-path"
            markerEnd={`url(#${uid}-arrow)`}
          />
          {tall && (
            <path d="M66 8V108" className="lab-path" markerEnd={`url(#${uid}-arrow)`} />
          )}
          <text x={tall ? 78 : 131} y={tall ? 32 : 112} textAnchor={tall ? 'start' : 'middle'} className="lab-small">
            INPUT
          </text>
          <text x={tall ? 282 : 754} y={tall ? 32 : 112} textAnchor={tall ? 'end' : 'middle'} className="lab-small">
            OUTPUT
          </text>
          <rect
            x={tall ? 22 : 276}
            y={tall ? 108 : 88}
            width={tall ? 316 : 324}
            height="88"
            rx="8"
            className="lab-node"
          />
          <text x={tall ? 180 : 438} y={tall ? 141 : 121} textAnchor="middle" className="lab-label">
            Computation + secret state
          </text>
          <text x={tall ? 180 : 438} y={tall ? 170 : 150} textAnchor="middle" className="lab-small">
            mathematical algorithm ≠ implementation
          </text>
          {[
            { x: tall ? 58 : 282, label: 'Timing / errors', key: 'remote' },
            { x: tall ? 180 : 438, label: 'Cache effects', key: 'resident' },
            { x: tall ? 302 : 594, label: 'Power / EM', key: 'physical' },
          ].map((item) => (
            <g key={item.key} className={focus === item.key ? 'lab-emphasis' : ''}>
              <path
                d={`M${item.x} ${tall ? 196 : 176}V${tall ? 320 : 336}`}
                className="lab-observation"
                markerEnd={`url(#${uid}-arrow)`}
              />
              <rect x={item.x - 46} y={tall ? 254 : 267} width="92" height="24" className="lab-mask" />
              <text x={item.x} y={tall ? 271 : 284} textAnchor="middle" className="lab-small">
                OBSERVE
              </text>
              <rect
                x={item.x - (tall ? 56 : 70)}
                y={tall ? 328 : 344}
                width={tall ? 112 : 140}
                height={tall ? 60 : 68}
                rx="8"
                className="lab-node"
              />
              <text x={item.x} y={tall ? 363 : 385} textAnchor="middle" className="lab-small">
                {item.label}
              </text>
            </g>
          ))}
          <path
            d={tall ? 'M119 440V196' : 'M50 365V208Q50 200 58 200H276'}
            className="lab-observation"
            markerEnd={`url(#${uid}-arrow)`}
          />
          <text x={tall ? 131 : 110} y={tall ? 434 : 184} className="lab-small">
            {tall ? 'DISTURB: induced fault' : 'DISTURB'}
          </text>
          {!tall && (
            <text x="30" y="394" className="lab-small">
              Induced fault
            </text>
          )}
        </svg>
      </div>
      <label className="lab-focus">
        Inspect an attacker model
        <select
          value={focus}
          onChange={(e) =>
            update({
              exploration: { ...position.exploration, focus: e.target.value },
            })
          }
        >
          <option value="remote">Remote observer</option>
          <option value="resident">Co-resident observer</option>
          <option value="physical">Physical access</option>
        </select>
      </label>
      <div className="sidechannel-note">
        <h4>{note.surface}</h4>
        <p>{note.question}</p>
        <p>{note.defense}</p>
      </div>
      <details>
        <summary>Read every path as text</summary>
        <ul>
          <li>INPUT → computation → OUTPUT is the intended interface.</li>
          <li>
            Computation → timing/errors, cache effects, or power/EM denotes
            possible outward observation.
          </li>
          <li>
            Induced disturbance → computation denotes an inward fault-injection
            path.
          </li>
          <li>
            Selection changes inspection focus. All paths remain visible;
            categories can overlap.
          </li>
        </ul>
      </details>
      <p className="lab-limit">
        Dashed paths are possible measurements or disturbances, not observed
        exfiltration events. Leakage and exploitability require evidence. No
        probability or quantitative scale is implied.
      </p>
    </section>
  );
}
