export interface SeedableParticipant {
  id: string;
  seed?: number | null;
  created_at?: string | null;
}

export function sortParticipantsBySeed<T extends SeedableParticipant>(
  participants: T[]
): T[] {
  return [...participants].sort((a, b) => {
    const sA = a.seed ?? Number.MAX_SAFE_INTEGER;
    const sB = b.seed ?? Number.MAX_SAFE_INTEGER;
    if (sA !== sB) return sA - sB;
    return (
      new Date(a.created_at || 0).getTime() -
      new Date(b.created_at || 0).getTime()
    );
  });
}

export function reorderParticipantSeeds<T extends SeedableParticipant>(
  participants: T[],
  index: number,
  direction: -1 | 1
): T[] | null {
  const targetIdx = index + direction;
  if (
    index < 0 ||
    index >= participants.length ||
    targetIdx < 0 ||
    targetIdx >= participants.length
  ) {
    return null;
  }
  const next = [...participants];
  const [moved] = next.splice(index, 1);
  next.splice(targetIdx, 0, moved);
  return next.map((p, i) => ({ ...p, seed: i + 1 }));
}

export function shuffleParticipantSeedsList<T extends SeedableParticipant>(
  participants: T[],
  rng: () => number = Math.random
): T[] {
  const shuffled = [...participants];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.map((p, i) => ({ ...p, seed: i + 1 }));
}
