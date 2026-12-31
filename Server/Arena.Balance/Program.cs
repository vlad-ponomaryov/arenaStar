using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Arena.Bots;
using Arena.Core.Balance;
using Arena.Core.Defs;
using Arena.Core.Modes;
using Arena.Net.Content;

namespace Arena.Balance
{
    /// <summary>
    /// dotnet run -c Release --project Server/Arena.Balance -- [--matches N] [--mode acorns|beast] [--bots novice|easy|medium]
    ///   [--seed N] [--set fighter.number=value ...] [--burst]
    /// Example: --set nova.recovery=24 --set nova.damage=1300 (numbers: FighterTuning.Names; time in ticks of 1/30 s).
    /// </summary>
    internal static class Program
    {
        private static int Main(string[] args)
        {
            CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
            int matches = 4000, seed = 1;
            ModeKind mode = ModeKind.Acorns;
            BotDifficulty bots = BotDifficulty.Medium;
            string pack = Path.Combine(AppContext.BaseDirectory, "ArenaContent.bytes");
            var changes = new List<string>();
            for (int i = 0; i < args.Length; i++)
            {
                switch (args[i])
                {
                    case "--matches": matches = int.Parse(args[++i]); break;
                    case "--seed": seed = int.Parse(args[++i]); break;
                    case "--mode": mode = args[++i] == "beast" ? ModeKind.LastBeast : ModeKind.Acorns; break;
                    case "--bots": bots = Enum.Parse<BotDifficulty>(args[++i], true); break;
                    case "--set": changes.Add(args[++i]); break;
                    case "--pack": pack = args[++i]; break;
                    default: Console.Error.WriteLine("Unknown argument " + args[i]); return 2;
                }
            }

            byte[] bytes = File.ReadAllBytes(pack);
            ContentBundle first = Load(bytes, changes);
            PrintBurst(first);
            var total = new BalanceStats(first.Fighters.Length);
            Parallel.For(0, matches, new ParallelOptions { MaxDegreeOfParallelism = Environment.ProcessorCount },
                () => (Content: Load(bytes, changes), Stats: new BalanceStats(first.Fighters.Length)),
                (i, _, local) => { BalanceRunner.Play(local.Content, mode, bots, seed * 100003 + i, local.Stats); return local; },
                local => { lock (total) total.Add(local.Stats); });
            Print(first, total, mode);
            return 0;
        }

        private static ContentBundle Load(byte[] bytes, List<string> changes)
        {
            ContentBundle content = ContentPackReader.Read(bytes, true);
            foreach (string change in changes)
            {
                string[] parts = change.Split('=', '.');
                int eq = change.IndexOf('='), dot = change.IndexOf('.');
                string id = change.Substring(0, dot), name = change.Substring(dot + 1, eq - dot - 1);
                FighterDef f = content.Fighters.First(x => x.Id == id);
                FighterTuning.Set(f, name, float.Parse(change.Substring(eq + 1)));
            }
            return content;
        }

        /// <summary>Seconds from the first shot of a fresh attacker (all charges) to the defeat of every fighter standing still.</summary>
        private static void PrintBurst(ContentBundle content)
        {
            MatchDefs defs = content.CreateMatchDefs(0, ModeKind.Acorns);
            var settings = new BalanceProbeSettings
            {
                MapWidth = 15, MapHeight = 21, DistanceFraction = 0.7f, MaxKillSeconds = 30f, FightSeconds = 30f, HitFraction = 0.5f, DummyHealth = 10000000,
                FullCharges = true
            };
            Console.WriteLine("Fresh burst, seconds to kill a target that stands still (row = attacker):");
            Console.WriteLine("        " + string.Join("", content.Fighters.Select(f => f.Id.PadLeft(8))));
            for (int a = 0; a < content.Fighters.Length; a++)
            {
                Console.Write(content.Fighters[a].Id.PadRight(8));
                for (int d = 0; d < content.Fighters.Length; d++) Console.Write(BalanceProbe.KillSeconds(defs, a, d, settings).ToString("0.00").PadLeft(8));
                Console.WriteLine();
            }
        }

        private static void Print(ContentBundle c, BalanceStats s, ModeKind mode)
        {
            Console.WriteLine($"\n{mode}: {s.Matches} matches, {s.Draws} draws, average {s.Ticks / 30.0 / s.Matches:0} s");
            Console.WriteLine("fighter    win%   ±    kills/m deaths/m   K/D  damage/m  kill s  fast kills  fast deaths/m");
            for (int i = 0; i < c.Fighters.Length; i++)
            {
                double g = s.Games[i], w = s.Wins[i] / g;
                Console.WriteLine($"{c.Fighters[i].Id,-8} {w * 100,6:0.0} {196 * Math.Sqrt(w * (1 - w) / g),4:0.0} {s.Kills[i] / g,9:0.00} {s.Deaths[i] / g,8:0.00} {(double)s.Kills[i] / Math.Max(1, s.Deaths[i]),6:0.00} {s.Damage[i] / g,9:0} {s.KillTicks[i] / 30.0 / Math.Max(1, s.Kills[i]),7:0.00} {100.0 * s.FastKills[i] / Math.Max(1, s.Kills[i]),9:0.0}% {s.FastDeaths[i] / g,11:0.00}");
            }
        }
    }
}
