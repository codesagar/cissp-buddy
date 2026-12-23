import index from '../data/course/connections-index.json' with { type: 'json' };
import {
  releaseId,
  sourceHash,
} from '../data/course/manifest.json' with { type: 'json' };
import type { ConnectionSummary, CourseManifest } from './types';

/** Summary metadata only, and only when it belongs to the loaded release. */
export function connectionCases(manifest: CourseManifest): ConnectionSummary[] {
  return manifest.releaseId === releaseId &&
    index.releaseId === releaseId &&
    manifest.sourceHash === sourceHash
    ? index.cases
    : [];
}
