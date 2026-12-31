using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using Arena.Editor.Data;
using Arena.Editor.Net;

namespace Arena.Headless
{
    /// <summary>
    /// Editor work that does not need the Unity editor (README.md): <c>seed</c>, <c>check</c>, <c>test [regex] [--shard i/n]</c>.
    /// Exit codes: 0 ok, 1 stale data or failed tests, 2 bad arguments.
    /// </summary>
    public static class Program
    {
        public static int Main(string[] args)
        {
            CultureInfo.CurrentCulture = CultureInfo.DefaultThreadCurrentCulture = CultureInfo.InvariantCulture;
            Directory.SetCurrentDirectory(FindProject());
            switch (args.Length == 0 ? null : args[0])
            {
                case "seed": return Seed();
                case "check": return Check();
                case "test": return Test(args);
                default:
                    Console.WriteLine("Usage: Arena.Headless seed | check | test [name regex] [--shard <i>/<n>]");
                    return 2;
            }
        }

        private static int Seed()
        {
            if (!RoundTripOk()) return 1;
            AssetStore.WriteFiles = true;
            DataSeeder.SeedAll();
            return 0;
        }

        /// <summary>The committed assets and the content pack are what DataSeeder.SeedAll makes of the current code.</summary>
        private static int Check()
        {
            if (!RoundTripOk()) return 1;
            byte[] committed = File.ReadAllBytes(ContentPackExporter.PackPath);
            // SeedAll exports the pack to its file; put the committed one back, a check changes nothing.
            byte[] seeded;
            try
            {
                DataSeeder.SeedAll();
                seeded = File.ReadAllBytes(ContentPackExporter.PackPath);
            }
            finally
            {
                File.WriteAllBytes(ContentPackExporter.PackPath, committed);
            }
            List<string> stale = AssetStore.Changed();
            if (!ContentPackExporter.BytesEqual(committed, seeded)) stale.Add(ContentPackExporter.PackPath);
            foreach (string path in stale) Console.WriteLine("stale: " + path);
            Console.WriteLine(stale.Count == 0 ? "DATA CHECK: OK" : "DATA CHECK: FAILED, run \"Arena.Headless seed\" and commit the files");
            return stale.Count == 0 ? 0 : 1;
        }

        private static bool RoundTripOk()
        {
            List<string> broken = AssetStore.VerifyRoundTrip();
            foreach (string error in broken) Console.WriteLine(error);
            if (broken.Count > 0) Console.WriteLine("UnityYaml cannot write these assets exactly: nothing was changed");
            return broken.Count == 0;
        }

        private static int Test(string[] args)
        {
            string filter = null;
            int shard = 0, shards = 1;
            for (int i = 1; i < args.Length; i++)
            {
                if (args[i] != "--shard") filter = args[i];
                else
                {
                    string[] parts = i + 1 < args.Length ? args[++i].Split('/') : Array.Empty<string>();
                    if (parts.Length != 2 || !int.TryParse(parts[0], out int number) || !int.TryParse(parts[1], out shards) || number < 1 || number > shards)
                    {
                        Console.WriteLine("--shard needs <i>/<n>, e.g. 1/4");
                        return 2;
                    }
                    shard = number - 1;
                }
            }
            return TestRunner.Run(Console.Out, filter, shard, shards) ? 0 : 1;
        }

        private static string FindProject()
        {
            foreach (string start in new[] { Directory.GetCurrentDirectory(), AppContext.BaseDirectory })
                for (DirectoryInfo dir = new DirectoryInfo(start); dir != null; dir = dir.Parent)
                    if (File.Exists(Path.Combine(dir.FullName, "Assets", "_Project", "Data", "GameDatabase.asset"))) return dir.FullName;
            throw new DirectoryNotFoundException("run Arena.Headless inside the Arena repository");
        }
    }
}
