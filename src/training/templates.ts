/** Built-in workout templates. Paces come from the runner's zones at run time. */
import { uid, type Block, type Segment, type Workout, type WorkoutKind } from './workout';

const seg = (label: string, zone: Segment['zone'], length: Segment['length']): Segment => ({
  id: uid(),
  label,
  zone,
  length,
});
const km = (k: number) => ({ kind: 'distance' as const, meters: k * 1000 });
const m = (meters: number) => ({ kind: 'distance' as const, meters });
const min = (n: number) => ({ kind: 'time' as const, seconds: n * 60 });
const sec = (n: number) => ({ kind: 'time' as const, seconds: n });
const block = (repeat: number, ...segments: Segment[]): Block => ({ id: uid('b'), repeat, segments });

export type TemplateOptions = {
  reps?: number;
  repMeters?: number;
  recoverySec?: number;
  tempoMin?: number;
  longKm?: number;
  fastFinishKm?: number;
  raceKm?: number;
  negativeSplit?: boolean;
};

export const TEMPLATE_INFO: { kind: WorkoutKind; name: string; blurb: string }[] = [
  { kind: 'intervals', name: 'Intervals', blurb: 'Warm-up, fast reps with jog recoveries, cool-down' },
  { kind: 'tempo', name: 'Tempo', blurb: '20 min comfortably hard between easy running' },
  { kind: 'long', name: 'Long run', blurb: 'Steady and easy, optional fast finish' },
  { kind: 'race', name: 'Race pace', blurb: 'Your predicted race pace, optional negative split' },
  { kind: 'progression', name: 'Progression', blurb: 'Easy → steady → tempo' },
];

export function makeTemplate(kind: WorkoutKind, o: TemplateOptions = {}): Workout {
  switch (kind) {
    case 'intervals': {
      const reps = o.reps ?? 6;
      return {
        id: uid('w'),
        name: `${reps} × ${o.repMeters ?? 400} m`,
        kind,
        blocks: [
          block(1, seg('Warm-up', 'easy', min(10))),
          block(reps, seg('Rep', 'interval', m(o.repMeters ?? 400)), seg('Recovery', 'easy', sec(o.recoverySec ?? 90))),
          block(1, seg('Cool-down', 'easy', min(10))),
        ],
      };
    }
    case 'tempo':
      return {
        id: uid('w'),
        name: `${o.tempoMin ?? 20} min tempo`,
        kind,
        blocks: [
          block(1, seg('Warm-up', 'easy', min(10))),
          block(1, seg('Tempo', 'tempo', min(o.tempoMin ?? 20))),
          block(1, seg('Cool-down', 'easy', min(10))),
        ],
      };
    case 'long': {
      const total = o.longKm ?? 12;
      const fast = Math.min(o.fastFinishKm ?? 0, total);
      const blocks = [block(1, seg('Long', 'long', km(total - fast)))];
      if (fast > 0) blocks.push(block(1, seg('Fast finish', 'steady', km(fast))));
      return { id: uid('w'), name: `${total} km long run`, kind, blocks };
    }
    case 'race': {
      const total = o.raceKm ?? 5;
      if (!o.negativeSplit) {
        return { id: uid('w'), name: `${total} km at race pace`, kind, blocks: [block(1, seg('Race', 'race', km(total)))] };
      }
      const half = total / 2;
      return {
        id: uid('w'),
        name: `${total} km negative split`,
        kind,
        blocks: [
          block(
            1,
            { ...seg('First half', 'race', km(half)), paceOffsetSec: 3 },
            { ...seg('Second half', 'race', km(half)), paceOffsetSec: -3 },
          ),
        ],
      };
    }
    case 'progression':
      return {
        id: uid('w'),
        name: 'Progression run',
        kind,
        blocks: [block(1, seg('Easy', 'easy', km(3)), seg('Steady', 'steady', km(3)), seg('Tempo', 'tempo', km(2)))],
      };
    default:
      return { id: uid('w'), name: 'My plan', kind: 'custom', blocks: [block(1, seg('Stage', 'steady', km(5)))] };
  }
}
