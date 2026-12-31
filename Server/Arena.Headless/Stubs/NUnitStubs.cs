// The NUnit calls our EditMode tests use, so they run with the .NET SDK alone (no package downloads, CLAUDE.md §4).
// Semantics follow NUnit 3: AreEqual compares numbers by value across types and collections element by element.
using System;
using System.Collections;
using System.Globalization;

namespace NUnit.Framework
{
    public delegate void TestDelegate();

    public sealed class AssertionException : Exception { public AssertionException(string message) : base(message) { } }

    [AttributeUsage(AttributeTargets.Method)] public sealed class TestAttribute : Attribute { }
    [AttributeUsage(AttributeTargets.Method)] public sealed class SetUpAttribute : Attribute { }
    [AttributeUsage(AttributeTargets.Method)] public sealed class TearDownAttribute : Attribute { }

    [AttributeUsage(AttributeTargets.Method, AllowMultiple = true)]
    public sealed class TestCaseAttribute : Attribute
    {
        public readonly object[] Arguments;
        public TestCaseAttribute(params object[] arguments) => Arguments = arguments ?? new object[] { null };
    }

    [AttributeUsage(AttributeTargets.Method | AttributeTargets.Class, AllowMultiple = true)]
    public sealed class CategoryAttribute : Attribute
    {
        public readonly string Name;
        public CategoryAttribute(string name) => Name = name;
    }

    public static class TestContext
    {
        internal static readonly System.Text.StringBuilder Output = new System.Text.StringBuilder();
        public static void WriteLine(string line) => Output.Append(line).Append('\n');
    }

    public interface IConstraint
    {
        /// <summary>Null if <paramref name="actual"/> meets the constraint, otherwise what is wrong.</summary>
        string Check(object actual);
    }

    public static class Is
    {
        public static IConstraint InRange(IComparable from, IComparable to) => new RangeConstraint(from, to);

        private sealed class RangeConstraint : IConstraint
        {
            private readonly IComparable _from, _to;

            public RangeConstraint(IComparable from, IComparable to)
            {
                _from = from;
                _to = to;
            }

            public string Check(object actual) => Assert.Compare(actual, _from) >= 0 && Assert.Compare(actual, _to) <= 0
                ? null : "expected " + Assert.Text(_from) + "…" + Assert.Text(_to) + ", got " + Assert.Text(actual);
        }
    }

    public static class Assert
    {
        public static void Fail(string message = null) => throw new AssertionException(message ?? "Assert.Fail");

        public static void IsTrue(bool condition, string message = null) => Require(condition, "expected true", message);
        public static void IsFalse(bool condition, string message = null) => Require(!condition, "expected false", message);
        public static void IsNull(object o, string message = null) => Require(o is null, "expected null, got " + o, message);
        public static void IsNotNull(object o, string message = null) => Require(o is object, "expected not null", message);
        public static void AreSame(object expected, object actual, string message = null) =>
            Require(ReferenceEquals(expected, actual), "expected the same object", message);

        public static void AreEqual(object expected, object actual, string message = null)
        {
            if (!Same(expected, actual)) Require(false, "expected " + Text(expected) + ", got " + Text(actual), message);
        }

        public static void AreEqual(double expected, double actual, double delta, string message = null)
        {
            bool ok = expected.Equals(actual) || Math.Abs(expected - actual) <= delta;
            if (!ok) Require(false, "expected " + Text(expected) + " ± " + Text(delta) + ", got " + Text(actual), message);
        }

        public static void AreNotEqual(object expected, object actual, string message = null)
        {
            if (Same(expected, actual)) Require(false, "expected not " + Text(expected), message);
        }

        public static void Greater(IComparable a, IComparable b, string message = null) => Ordered(Compare(a, b) > 0, a, ">", b, message);
        public static void GreaterOrEqual(IComparable a, IComparable b, string message = null) => Ordered(Compare(a, b) >= 0, a, "≥", b, message);
        public static void Less(IComparable a, IComparable b, string message = null) => Ordered(Compare(a, b) < 0, a, "<", b, message);
        public static void LessOrEqual(IComparable a, IComparable b, string message = null) => Ordered(Compare(a, b) <= 0, a, "≤", b, message);

        public static void IsEmpty(object o, string message = null)
        {
            bool empty = o is string s ? s.Length == 0 : !((IEnumerable)o).GetEnumerator().MoveNext();
            Require(empty, "expected empty, got " + o, message);
        }

        /// <summary>Like NUnit: exactly <typeparamref name="T"/>, not a derived type.</summary>
        public static T Throws<T>(TestDelegate action, string message = null) where T : Exception
        {
            Exception thrown = null;
            try
            {
                action();
            }
            catch (Exception e)
            {
                thrown = e;
            }
            Require(thrown != null && thrown.GetType() == typeof(T),
                "expected " + typeof(T).Name + ", got " + (thrown == null ? "no exception" : thrown.ToString()), message);
            return (T)thrown;
        }

        public static void DoesNotThrow(TestDelegate action, string message = null)
        {
            try
            {
                action();
            }
            catch (Exception e)
            {
                Require(false, "unexpected " + e, message);
            }
        }

        public static void That(object actual, IConstraint constraint, string message = null) => Constrain(actual, constraint, message);
        public static void That(TestDelegate actual, IConstraint constraint, string message = null) => Constrain(actual, constraint, message);

        private static void Constrain(object actual, IConstraint constraint, string message)
        {
            string error = constraint.Check(actual);
            Require(error == null, error, message);
        }

        private static void Ordered(bool ok, object a, string relation, object b, string message)
        {
            if (!ok) Require(false, "expected " + Text(a) + " " + relation + " " + Text(b), message);
        }

        private static void Require(bool ok, string problem, string message)
        {
            if (!ok) throw new AssertionException(string.IsNullOrEmpty(message) ? problem : message + ": " + problem);
        }

        internal static string Text(object o) => o is null ? "null" : Convert.ToString(o, CultureInfo.InvariantCulture);

        internal static int Compare(object a, object b) =>
            IsNumber(a) && IsNumber(b) ? CompareNumbers(a, b) : ((IComparable)a).CompareTo(b);

        internal static bool Same(object a, object b)
        {
            if (a is null || b is null) return a is null && b is null;
            if (IsNumber(a) && IsNumber(b)) return CompareNumbers(a, b) == 0;
            if (a is string || b is string || !(a is IEnumerable x) || !(b is IEnumerable y)) return a.Equals(b);
            IEnumerator i = x.GetEnumerator(), j = y.GetEnumerator();
            while (true)
            {
                bool more = i.MoveNext();
                if (more != j.MoveNext()) return false;
                if (!more) return true;
                if (!Same(i.Current, j.Current)) return false;
            }
        }

        private static bool IsNumber(object o) => o is IConvertible && !(o is Enum) &&
            Type.GetTypeCode(o.GetType()) >= TypeCode.SByte && Type.GetTypeCode(o.GetType()) <= TypeCode.Decimal;

        private static bool IsReal(object o) => o is float || o is double;

        private static int CompareNumbers(object a, object b) => IsReal(a) || IsReal(b)
            ? Convert.ToDouble(a, CultureInfo.InvariantCulture).CompareTo(Convert.ToDouble(b, CultureInfo.InvariantCulture))
            : Convert.ToDecimal(a, CultureInfo.InvariantCulture).CompareTo(Convert.ToDecimal(b, CultureInfo.InvariantCulture));
    }

    public static class CollectionAssert
    {
        public static void AreEqual(IEnumerable expected, IEnumerable actual, string message = null) => Assert.AreEqual(expected, actual, message);

        public static void Contains(IEnumerable collection, object item)
        {
            foreach (object o in collection)
                if (Assert.Same(o, item)) return;
            Assert.Fail("the collection has no " + item);
        }
    }

    public static class StringAssert
    {
        public static void Contains(string expected, string actual) =>
            Assert.IsTrue(actual != null && actual.Contains(expected), "\"" + actual + "\" has no \"" + expected + "\"");
    }
}
