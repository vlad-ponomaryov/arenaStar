using Arena.Core.Sim;

namespace Arena.Balance
{
    /// <summary>Sums over many bot matches, one row per fighter (Docs/Balance.md).</summary>
    public sealed class BalanceStats
    {
        public const int KillBins = 24; // quarter-second steps of the time to kill; the last bin is "longer"
        public const int BinTicks = SimLimits.TickRate / 4;

        public readonly int Fighters;
        public int Matches, Draws;
        public long Ticks;
        public readonly int[] Games, Wins, Kills, Deaths, FastKills, FastDeaths, Places;
        public readonly long[] Damage, Healing, KillTicks;
        public readonly int[] KillTimes; // fighter × bin
        public readonly int[] Versus;    // killer × victim

        public BalanceStats(int fighters)
        {
            Fighters = fighters;
            Games = new int[fighters];
            Wins = new int[fighters];
            Kills = new int[fighters];
            Deaths = new int[fighters];
            FastKills = new int[fighters];
            FastDeaths = new int[fighters];
            Places = new int[fighters];
            Damage = new long[fighters];
            Healing = new long[fighters];
            KillTicks = new long[fighters];
            KillTimes = new int[fighters * KillBins];
            Versus = new int[fighters * fighters];
        }

        public void Add(BalanceStats o)
        {
            Matches += o.Matches;
            Draws += o.Draws;
            Ticks += o.Ticks;
            Sum(Games, o.Games); Sum(Wins, o.Wins); Sum(Kills, o.Kills); Sum(Deaths, o.Deaths); Sum(FastKills, o.FastKills);
            Sum(FastDeaths, o.FastDeaths); Sum(Places, o.Places); Sum(KillTimes, o.KillTimes); Sum(Versus, o.Versus);
            for (int i = 0; i < Fighters; i++)
            {
                Damage[i] += o.Damage[i];
                Healing[i] += o.Healing[i];
                KillTicks[i] += o.KillTicks[i];
            }
        }

        private static void Sum(int[] a, int[] b)
        {
            for (int i = 0; i < a.Length; i++) a[i] += b[i];
        }
    }
}
