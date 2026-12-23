import {
  ArchiveRestore, BellRing, BrickWall, Bug, Building2, CircleDot, Clock, Cloud,
  CodeXml, Database, DoorOpen, Factory, FileBadge, FileSearch, FileText,
  Fingerprint, Flame, FlaskConical, KeyRound, Landmark, Laptop, MessageSquare,
  Network, Package, RefreshCw, Scale, ScrollText, Server, Shield, Split, Stamp,
  Trash2, TriangleAlert, UserRound, VenetianMask,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { NodeIconName } from '../lib/course/node-icon';

const icons: Record<NodeIconName, LucideIcon> = {
  key: KeyRound,
  certificate: FileBadge,
  attacker: VenetianMask,
  flame: Flame,
  clock: Clock,
  scale: Scale,
  restore: ArchiveRestore,
  bell: BellRing,
  bug: Bug,
  network: Network,
  wall: BrickWall,
  cloud: Cloud,
  factory: Factory,
  device: Laptop,
  person: UserRound,
  identity: Fingerprint,
  risk: TriangleAlert,
  database: Database,
  server: Server,
  code: CodeXml,
  log: ScrollText,
  evidence: FileSearch,
  test: FlaskConical,
  door: DoorOpen,
  building: Building2,
  package: Package,
  money: Landmark,
  message: MessageSquare,
  decision: Split,
  policy: FileText,
  approve: Stamp,
  change: RefreshCw,
  control: Shield,
  bin: Trash2,
  node: CircleDot,
};
/** Decorative: the visible label always carries the meaning. */
export function NodeIcon({ name, size = 20, ...position }: { name: NodeIconName; size?: number; x?: number; y?: number }) {
  const Icon = icons[name];
  return <Icon size={size} aria-hidden="true" {...position} />;
}
