import { Suspense, cache } from "react";
import { Metadata } from "next";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { countSetsWon, extractSetsData } from "@/lib/scoring/sets";
import { formatTeamOrPlayerName } from "@/lib/utils/formatName";
import { getMatchEventName } from "@/lib/utils/matchEventName";
import MatchDetailClient from "./MatchDetailClient";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getMatchById = cache(async (matchId: string) => {
  if (!UUID_REGEX.test(matchId)) {
    return null;
  }

  const supabase = await getSupabaseServerClient();
  const { data, error } = await supabase
    .from("matches")
    .select("*, tournaments(*)")
    .eq("id", matchId)
    .single();

  if (error || !data) {
    return null;
  }

  return data;
});

type Props = {
  params: Promise<{ matchId: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { matchId } = await params;
  const match = await getMatchById(matchId);

  if (!match) {
    return {
      title: 'Match Not Found',
      description: 'Follow live matches, tournaments, and scores on ScoreBoard.',
    };
  }

  const p1 = formatTeamOrPlayerName(match.participants?.[0]?.name) || "TBD";
  const p2 = formatTeamOrPlayerName(match.participants?.[1]?.name) || "TBD";
  const parsedSets = extractSetsData(match.scores);
  const sets =
    parsedSets.length > 0
      ? [countSetsWon(parsedSets, 0), countSetsWon(parsedSets, 1)]
      : [match.scores?.current?.home ?? 0, match.scores?.current?.away ?? 0];

  const eventName = getMatchEventName(match);
  const title = eventName ? `${p1} vs ${p2} | ${eventName}` : `${p1} vs ${p2}`;
  const rawDescription = `Live Score: ${sets[0]} - ${sets[1]} · ${p1} vs ${p2}${eventName ? ` (${eventName})` : ""}. Watch live scores on ScoreBoard.`;
  const description =
    rawDescription.length > 120 ? `${rawDescription.slice(0, 117)}...` : rawDescription;
  const ogImageUrl = `/api/og/match?id=${matchId}`;

  return {
    title,
    description,
    openGraph: {
      type: "website",
      siteName: "ScoreBoard",
      title,
      description,
      url: `https://skorbrd.com/match/${matchId}`,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${p1} vs ${p2}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

async function MatchDetailsLoader({ params }: Props) {
  const { matchId } = await params;

  if (!UUID_REGEX.test(matchId)) {
    return <MatchDetailClient initialMatch={null} initialEvents={[]} />;
  }

  const supabase = await getSupabaseServerClient();

  const [mData, eventsRes] = await Promise.all([
    getMatchById(matchId),
    supabase
      .from("match_events")
      .select("*")
      .eq("match_id", matchId)
      .order("created_at", { ascending: true }),
  ]);

  let initialMatch: any = null;

  if (mData) {
    const ownerId = mData.organizer_id || mData.tournaments?.organizer_id;
    const needOrganizerFetch = Boolean(ownerId && ownerId !== mData.umpire_id);

    const [umpireRes, organizerRes] = await Promise.all([
      mData.umpire_id
        ? supabase.from("users").select("id, username, display_name").eq("id", mData.umpire_id).single()
        : Promise.resolve({ data: null }),
      needOrganizerFetch
        ? supabase.from("users").select("id, username").eq("id", ownerId).single()
        : Promise.resolve({ data: null }),
    ]);

    const umpireData = umpireRes.data ?? null;
    const organizerData =
      ownerId && ownerId === mData.umpire_id ? umpireData : (organizerRes.data ?? null);

    initialMatch = { ...mData, umpire: umpireData, organizer: organizerData };
  }

  return (
    <MatchDetailClient
      initialMatch={initialMatch}
      initialEvents={eventsRes.data ?? []}
    />
  );
}

export default function MatchDetailsPage({ params }: Props) {
  return (
    <Suspense fallback={<div className="p-10 text-white bg-gray-950 min-h-screen text-center">Loading Match...</div>}>
      <MatchDetailsLoader params={params} />
    </Suspense>
  );
}
