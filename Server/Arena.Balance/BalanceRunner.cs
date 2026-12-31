using Arena.Bots;
using Arena.Bots.Defs;
using Arena.Core.Defs;
using Arena.Core.Input;
using Arena.Core.Modes;
using Arena.Core.Sim;
using Arena.Core.Sim.Events;
using Arena.Core.State;
using Arena.Net.Content;

namespace Arena.Balance
{
    /// <summary>
    /// Plays whole matches of bots with the real simulation and counts who wins and how fast fighters fall. Fighters are drawn
    /// at random for every match, maps in turn. "Fast" kill: from full health to defeat within one second, mostly by the
    /// killer alone — the case a player feels as "killed me in two taps".
    /// </summary>
    public static class BalanceRunner
    {
        private const int TeamSize = 3;
        private const int FastTicks = SimLimits.TickRate;
        private const float FastShare = 0.7f;

        public static void Play(ContentBundle content, ModeKind mode, BotDifficulty difficulty, int seed, BalanceStats stats)
        {
            int[] maps = content.MapsFor(mode).MapIndices;
            MatchDefs defs = content.CreateMatchDefs(maps[(seed & 0x7fffffff) % maps.Length], mode);
            bool freeForAll = mode == ModeKind.LastBeast;
            var picks = new int[freeForAll ? SimLimits.MaxFighters : TeamSize * 2];
            MatchSetupBuilder.PickRandomFighters(defs, picks, new bool[picks.Length], freeForAll ? 0 : TeamSize, seed);
            int level = content.Policy.FighterLevel;
            bool unlock = content.Policy.UnlockAllAbilities;
            MatchSetup setup = freeForAll
                ? MatchSetupBuilder.CreateFreeForAll(defs, picks, level, unlock, seed)
                : MatchSetupBuilder.CreateTeams(defs, picks, TeamSize, level, unlock, seed);
            var sim = new MatchSimulation(defs, setup);
            var bots = new BotController(content.BotBehaviour);
            BotDifficultyDef bot = content.FindBotDifficulty(difficulty);
            for (int i = 0; i < picks.Length; i++) bots.AddBot(i, bot, seed);

            var inputs = new PlayerInput[SimLimits.MaxFighters];
            var hurtSince = new int[picks.Length];
            var hurtBy = new int[picks.Length * picks.Length];
            while (!sim.IsEnded)
            {
                for (int i = 0; i < inputs.Length; i++) inputs[i] = default;
                bots.Update(sim.State, defs, sim.Events, inputs);
                sim.Tick(inputs);
                Watch(sim, picks, hurtSince, hurtBy, stats);
            }

            stats.Matches++;
            stats.Ticks += sim.State.Globals.Tick;
            int winner = sim.State.Mode.WinnerTeam;
            if (winner < 0) stats.Draws++;
            for (int i = 0; i < picks.Length; i++)
            {
                int f = picks[i];
                ref FighterStats s = ref sim.State.Stats[i];
                stats.Games[f]++;
                if (setup.Slots[i].Team == winner) stats.Wins[f]++;
                stats.Kills[f] += s.Kills;
                stats.Deaths[f] += s.Deaths;
                stats.Damage[f] += s.DamageDealt;
                stats.Healing[f] += s.HealingDone;
                stats.Places[f] += s.Place;
            }
        }

        private static void Watch(MatchSimulation sim, int[] picks, int[] hurtSince, int[] hurtBy, BalanceStats stats)
        {
            int n = picks.Length;
            for (int e = 0; e < sim.Events.Count; e++)
            {
                ref readonly SimEvent ev = ref sim.Events[e];
                if (ev.Type == SimEventType.Damaged)
                {
                    ref FighterState t = ref sim.State.Fighters[ev.Target];
                    if (t.Health + ev.Value >= t.MaxHealth)
                    {
                        hurtSince[ev.Target] = ev.Tick;
                        for (int i = 0; i < n; i++) hurtBy[ev.Target * n + i] = 0;
                    }
                    if (ev.Source >= 0) hurtBy[ev.Target * n + ev.Source] += ev.Value;
                }
                else if (ev.Type == SimEventType.FighterDefeated && ev.Source >= 0 && ev.Source != ev.Target)
                {
                    int killer = picks[ev.Source], victim = picks[ev.Target], ticks = ev.Tick - hurtSince[ev.Target];
                    stats.KillTicks[killer] += ticks;
                    int bin = ticks / BalanceStats.BinTicks;
                    stats.KillTimes[killer * BalanceStats.KillBins + (bin < BalanceStats.KillBins ? bin : BalanceStats.KillBins - 1)]++;
                    stats.Versus[killer * stats.Fighters + victim]++;
                    if (ticks > FastTicks || hurtBy[ev.Target * n + ev.Source] < sim.State.Fighters[ev.Target].MaxHealth * FastShare) continue;
                    stats.FastKills[killer]++;
                    stats.FastDeaths[victim]++;
                }
            }
        }
    }
}
