// The part of UnityEngine that Arena.Data, DataSeeder and the engine-free tests compile against. No behaviour beyond plain
// data: anything that needs the real engine must stay out of Arena.Headless.
using System;
using System.Collections.Generic;

namespace UnityEngine
{
    public class Object
    {
        public string name;

        /// <summary>Reference text of the asset in YAML, e.g. <c>{fileID: 11400000, guid: …, type: 2}</c>; null = not an asset.</summary>
        internal string AssetReference;

        public static void DestroyImmediate(Object o) { }
        public static implicit operator bool(Object o) => o is object;
    }

    public class ScriptableObject : Object
    {
        public static T CreateInstance<T>() where T : ScriptableObject => Activator.CreateInstance<T>();
    }

    public class Material : Object { }
    public class Mesh : Object { }
    public class AudioClip : Object { }

    public class TextAsset : Object
    {
        public byte[] bytes;
    }

    public struct Color
    {
        public float r, g, b, a;

        public Color(float r, float g, float b, float a = 1f)
        {
            this.r = r;
            this.g = g;
            this.b = b;
            this.a = a;
        }

        public static Color white => new Color(1f, 1f, 1f);
        public static Color black => new Color(0f, 0f, 0f);
    }

    public struct Vector2
    {
        public float x, y;

        public Vector2(float x, float y)
        {
            this.x = x;
            this.y = y;
        }
    }

    public struct Keyframe
    {
        public float time, value, inTangent, outTangent;

        public Keyframe(float time, float value) : this(time, value, 0f, 0f) { }

        public Keyframe(float time, float value, float inTangent, float outTangent)
        {
            this.time = time;
            this.value = value;
            this.inTangent = inTangent;
            this.outTangent = outTangent;
        }
    }

    public class AnimationCurve
    {
        public Keyframe[] keys;

        public AnimationCurve(params Keyframe[] keys) => this.keys = keys ?? Array.Empty<Keyframe>();

        public int length => keys.Length;

        /// <summary>Hermite interpolation between the keys, clamped outside (like the default wrap mode).</summary>
        public float Evaluate(float t)
        {
            if (keys.Length == 0) return 0f;
            if (t <= keys[0].time) return keys[0].value;
            for (int i = 1; i < keys.Length; i++)
            {
                Keyframe a = keys[i - 1], b = keys[i];
                if (t > b.time) continue;
                float dt = b.time - a.time;
                float s = (t - a.time) / dt, s2 = s * s, s3 = s2 * s;
                return (2f * s3 - 3f * s2 + 1f) * a.value + (s3 - 2f * s2 + s) * dt * a.outTangent
                    + (3f * s2 - 2f * s3) * b.value + (s3 - s2) * dt * b.inTangent;
            }
            return keys[keys.Length - 1].value;
        }
    }

    public static class Debug
    {
        /// <summary>Set by the test runner: the logs of passing tests are not printed.</summary>
        internal static bool Quiet;

        public static void Log(object message)
        {
            if (!Quiet) Console.WriteLine(message);
        }
    }

    /// <summary>In memory only: tests must not see each other's or the machine's settings files.</summary>
    public static class PlayerPrefs
    {
        private static readonly Dictionary<string, int> Ints = new Dictionary<string, int>();
        public static bool HasKey(string key) => Ints.ContainsKey(key);
        public static int GetInt(string key) => Ints.TryGetValue(key, out int value) ? value : 0;
        public static void SetInt(string key, int value) => Ints[key] = value;
        public static void Save() { }
    }

    public enum SystemLanguage { English, Russian }

    public static class Application
    {
        public static SystemLanguage systemLanguage => SystemLanguage.English;
    }

    [AttributeUsage(AttributeTargets.Class)]
    public sealed class CreateAssetMenuAttribute : Attribute
    {
        public string fileName;
        public string menuName;
    }

    [AttributeUsage(AttributeTargets.Field)]
    public sealed class TooltipAttribute : Attribute { public TooltipAttribute(string text) { } }

    [AttributeUsage(AttributeTargets.Field, AllowMultiple = true)]
    public sealed class HeaderAttribute : Attribute { public HeaderAttribute(string text) { } }

    [AttributeUsage(AttributeTargets.Field)]
    public sealed class MinAttribute : Attribute { public MinAttribute(float min) { } }

    [AttributeUsage(AttributeTargets.Field)]
    public sealed class RangeAttribute : Attribute { public RangeAttribute(float min, float max) { } }

    [AttributeUsage(AttributeTargets.Field)]
    public sealed class TextAreaAttribute : Attribute { }
}

namespace UnityEngine.Audio
{
    public class AudioMixer : Object { }
    public class AudioMixerGroup : Object { }
}

namespace UnityEngine.TestTools.Constraints
{
    /// <summary>Unity's profiler-based constraint, here on the exact per-thread counter of CoreCLR.</summary>
    public static class Is
    {
        public static AllocationConstraint AllocatingGCMemory() => new AllocationConstraint(true);
        public static NotAllocating Not => default;

        public readonly struct NotAllocating { public AllocationConstraint AllocatingGCMemory() => new AllocationConstraint(false); }
    }

    public sealed class AllocationConstraint : NUnit.Framework.IConstraint
    {
        private readonly bool _expected;

        public AllocationConstraint(bool expected) => _expected = expected;

        public string Check(object actual)
        {
            var action = (NUnit.Framework.TestDelegate)actual;
            long before = GC.GetAllocatedBytesForCurrentThread();
            action();
            long bytes = GC.GetAllocatedBytesForCurrentThread() - before;
            return bytes > 0 == _expected ? null : "allocated " + bytes + " bytes";
        }
    }
}
