using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text.RegularExpressions;
using NUnit.Framework;

namespace Arena.Headless
{
    /// <summary>Runs the linked EditMode tests one after another in one process, a new fixture object per test (all our
    /// fixtures use per-test state only). Categories Long and Perf are skipped as in Tools/test.ps1 unless the filter names them.</summary>
    public static class TestRunner
    {
        private static readonly string[] SkippedCategories = { "Long", "Perf" };

        public static bool Run(TextWriter output, string filter, int shard, int shards)
        {
            UnityEngine.Debug.Quiet = true;
            var regex = new Regex(filter ?? string.Empty);
            int passed = 0, failed = 0, skipped = 0, index = 0;
            var slow = new List<(double Seconds, string Name)>();
            foreach (Type type in typeof(TestRunner).Assembly.GetTypes().OrderBy(t => t.FullName, StringComparer.Ordinal))
            {
                MethodInfo[] methods = type.GetMethods(BindingFlags.Instance | BindingFlags.Static | BindingFlags.Public);
                foreach (MethodInfo m in methods)
                {
                    foreach (object[] arguments in Cases(m))
                    {
                        string name = type.FullName + "." + m.Name + (arguments.Length == 0 ? "" : "(" + string.Join(", ", arguments) + ")");
                        if (!regex.IsMatch(name)) continue;
                        if (filter == null && IsSkipped(type, m))
                        {
                            skipped++;
                            continue;
                        }
                        if (index++ % shards != shard) continue;
                        var time = Stopwatch.StartNew();
                        string error = RunOne(type, m, arguments, methods);
                        slow.Add((time.Elapsed.TotalSeconds, name));
                        if (error == null) passed++;
                        else
                        {
                            failed++;
                            output.WriteLine("FAIL " + name + "\n     " + error.Replace("\n", "\n     "));
                        }
                        // Balance tables, network numbers: wanted when the test is picked by name, noise in a full run.
                        if ((filter != null || error != null) && TestContext.Output.Length > 0) output.Write(TestContext.Output);
                    }
                }
            }
            foreach ((double seconds, string name) in slow.OrderByDescending(s => s.Seconds).Take(3))
                output.WriteLine("slowest " + seconds.ToString("0.0") + " s  " + name);
            output.WriteLine("TESTS: passed " + passed + ", failed " + failed + ", skipped " + skipped);
            return failed == 0 && passed > 0;
        }

        private static IEnumerable<object[]> Cases(MethodInfo m)
        {
            foreach (TestCaseAttribute c in m.GetCustomAttributes<TestCaseAttribute>()) yield return c.Arguments;
            if (m.GetCustomAttribute<TestAttribute>() != null && m.GetParameters().Length == 0) yield return Array.Empty<object>();
        }

        private static bool IsSkipped(Type type, MethodInfo m) =>
            type.GetCustomAttributes<CategoryAttribute>().Concat(m.GetCustomAttributes<CategoryAttribute>()).Any(c => SkippedCategories.Contains(c.Name));

        private static string RunOne(Type type, MethodInfo test, object[] arguments, MethodInfo[] methods)
        {
            TestContext.Output.Clear();
            try
            {
                object fixture = test.IsStatic ? null : Activator.CreateInstance(type);
                Call<SetUpAttribute>(fixture, methods);
                try
                {
                    ParameterInfo[] p = test.GetParameters();
                    var values = new object[p.Length];
                    for (int i = 0; i < p.Length; i++)
                        values[i] = arguments[i] == null || p[i].ParameterType.IsInstanceOfType(arguments[i])
                            ? arguments[i] : Convert.ChangeType(arguments[i], p[i].ParameterType);
                    test.Invoke(fixture, values);
                }
                finally
                {
                    Call<TearDownAttribute>(fixture, methods);
                }
                return null;
            }
            catch (TargetInvocationException e) when (e.InnerException is AssertionException a)
            {
                return a.Message;
            }
            catch (TargetInvocationException e)
            {
                return e.InnerException.ToString();
            }
        }

        private static void Call<T>(object fixture, MethodInfo[] methods) where T : Attribute
        {
            foreach (MethodInfo m in methods)
                if (m.GetCustomAttribute<T>() != null) m.Invoke(fixture, null);
        }
    }
}
