using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Reflection;
using System.Text;

namespace Arena.Headless
{
    /// <summary>
    /// Fields of a ScriptableObject ↔ the body of its <c>.asset</c> file, in the format Unity writes (text serialization). Covers
    /// what our config assets use: numbers, bools, enums, strings, colours, curves, asset references, nested [Serializable]
    /// classes, arrays and lists. <c>AssetStore.VerifyRoundTrip</c> proves on every run that the committed files re-encode to
    /// the same bytes, so a value that this class cannot write exactly is an error, not a silent change.
    /// </summary>
    public static class UnityYaml
    {
        private const string EmptyReference = "{fileID: 0}";

        // ---- reading -------------------------------------------------------------------------------------------------

        private sealed class Lines
        {
            public string[] Text;
            public int Next;
            public bool End => Next >= Text.Length || Text[Next].Length == 0;
            public string Current => Text[Next];
            public int Indent => Current.Length - Current.TrimStart(' ').Length;
        }

        /// <summary>Fills the serialized fields of <paramref name="target"/> from the lines after the asset header.</summary>
        public static void Read(object target, string[] body, Func<string, Type, object> resolve)
        {
            var lines = new Lines { Text = body };
            ReadFields(target, lines, 2, resolve);
            if (!lines.End) throw new FormatException("unexpected line: " + lines.Current);
        }

        private static void ReadFields(object target, Lines lines, int indent, Func<string, Type, object> resolve)
        {
            while (!lines.End && lines.Indent == indent && lines.Current[indent] != '-') ReadField(target, lines, indent, resolve);
        }

        private static void ReadField(object target, Lines lines, int indent, Func<string, Type, object> resolve)
        {
            string line = lines.Current;
            int colon = line.IndexOf(':', indent);
            string key = line.Substring(indent, colon - indent);
            // Not a field of the class any more (or an engine field): Unity drops it on the next save, we refuse to guess.
            FieldInfo field = target.GetType().GetField(key, BindingFlags.Instance | BindingFlags.Public)
                ?? throw new FormatException(target.GetType().Name + " has no field " + key);
            string value = line.Substring(colon + 1).TrimStart(' ');
            lines.Next++;
            field.SetValue(target, ReadValue(field.FieldType, value, lines, indent, resolve));
        }

        private static object ReadValue(Type type, string value, Lines lines, int indent, Func<string, Type, object> resolve)
        {
            Type element = ElementType(type);
            if (element == typeof(int)) return ReadPackedInts(type, value);
            if (element != null)
            {
                var items = new List<object>();
                while (value != "[]" && !lines.End && lines.Indent == indent && lines.Current[indent] == '-')
                {
                    string item = lines.Current.Substring(indent + 2);
                    if (IsNested(element))
                    {
                        // "- Key: value" is the first field of the item: read it as a line of the nested mapping.
                        lines.Text[lines.Next] = new string(' ', indent + 2) + item;
                        object o = Activator.CreateInstance(element);
                        ReadFields(o, lines, indent + 2, resolve);
                        items.Add(o);
                    }
                    else
                    {
                        lines.Next++;
                        items.Add(ReadValue(element, item, lines, indent, resolve));
                    }
                }
                var array = Array.CreateInstance(element, items.Count);
                for (int i = 0; i < items.Count; i++) array.SetValue(items[i], i);
                return type.IsArray ? array : Activator.CreateInstance(type, array);
            }
            if (type == typeof(UnityEngine.AnimationCurve)) return ReadCurve(lines, indent + 2);
            if (type == typeof(UnityEngine.Color))
            {
                float[] c = ReadInline(value);
                return new UnityEngine.Color(c[0], c[1], c[2], c[3]);
            }
            if (type == typeof(UnityEngine.Vector2))
            {
                float[] v = ReadInline(value);
                return new UnityEngine.Vector2(v[0], v[1]);
            }
            if (typeof(UnityEngine.Object).IsAssignableFrom(type)) return value == EmptyReference ? null : resolve(value, type);
            if (IsNested(type))
            {
                object o = Activator.CreateInstance(type);
                ReadFields(o, lines, indent + 2, resolve);
                return o;
            }
            if (type == typeof(string))
            {
                // A long string continues on deeper lines; a fold is one space.
                while (!lines.End && lines.Indent > indent && !IsClosed(value)) value = Unfold(value, lines.Text[lines.Next++].Trim(' '));
                return Unquote(value);
            }
            if (type == typeof(bool)) return value == "1";
            if (type.IsEnum) return Enum.ToObject(type, int.Parse(value, CultureInfo.InvariantCulture));
            return Convert.ChangeType(value, type, CultureInfo.InvariantCulture);
        }

        /// <summary>Unity packs int arrays as little-endian hex: 25, 50 → 1900000032000000.</summary>
        private static object ReadPackedInts(Type type, string value)
        {
            byte[] bytes = Convert.FromHexString(value == "[]" ? string.Empty : value);
            var numbers = new int[bytes.Length / sizeof(int)];
            Buffer.BlockCopy(bytes, 0, numbers, 0, bytes.Length);
            return type.IsArray ? numbers : new List<int>(numbers);
        }

        private static bool IsClosed(string value)
        {
            if (value.Length == 0 || value[0] != '"' && value[0] != '\'') return false;
            char quote = value[0];
            int i = 1;
            for (; i < value.Length; i++)
            {
                if (quote == '"' && value[i] == '\\') i++;
                else if (value[i] == quote)
                {
                    if (quote == '\'' && i + 1 < value.Length && value[i + 1] == quote) i++;
                    else return true;
                }
            }
            return false;
        }

        private static string Unfold(string start, string next)
        {
            // In double quotes a trailing backslash joins the lines, a leading one keeps the space after it.
            if (start.Length > 0 && start[0] == '"' && start.EndsWith("\\", StringComparison.Ordinal))
                return start.Substring(0, start.Length - 1) + (next.StartsWith("\\ ", StringComparison.Ordinal) ? next.Substring(1) : next);
            return start + " " + next;
        }

        private static string Unquote(string value)
        {
            if (value.Length < 2) return value;
            if (value[0] == '\'') return value.Substring(1, value.Length - 2).Replace("''", "'");
            if (value[0] != '"') return value;
            var text = new StringBuilder();
            for (int i = 1; i < value.Length - 1; i++)
            {
                if (value[i] != '\\')
                {
                    text.Append(value[i]);
                    continue;
                }
                char code = value[++i];
                int hex = code == 'x' ? 2 : code == 'u' ? 4 : 0;
                if (hex > 0)
                {
                    text.Append((char)int.Parse(value.Substring(i + 1, hex), NumberStyles.HexNumber, CultureInfo.InvariantCulture));
                    i += hex;
                }
                else text.Append(code == 'n' ? '\n' : code == 't' ? '\t' : code);
            }
            return text.ToString();
        }

        private static float[] ReadInline(string value)
        {
            string[] parts = value.Trim('{', '}').Split(',');
            var numbers = new float[parts.Length];
            for (int i = 0; i < parts.Length; i++)
                numbers[i] = float.Parse(parts[i].Substring(parts[i].IndexOf(':') + 1), CultureInfo.InvariantCulture);
            return numbers;
        }

        private static UnityEngine.AnimationCurve ReadCurve(Lines lines, int indent)
        {
            var keys = new List<UnityEngine.Keyframe>();
            var key = default(UnityEngine.Keyframe);
            bool any = false;
            while (!lines.End && lines.Indent >= indent)
            {
                string line = lines.Current.TrimStart(' ', '-');
                if (lines.Current.TrimStart(' ').StartsWith("-", StringComparison.Ordinal))
                {
                    if (any) keys.Add(key);
                    any = true;
                    key = default;
                }
                int colon = line.IndexOf(':');
                string value = line.Substring(colon + 1).Trim();
                switch (line.Substring(0, colon))
                {
                    case "time": key.time = float.Parse(value, CultureInfo.InvariantCulture); break;
                    case "value": key.value = float.Parse(value, CultureInfo.InvariantCulture); break;
                    case "inSlope": key.inTangent = float.Parse(value, CultureInfo.InvariantCulture); break;
                    case "outSlope": key.outTangent = float.Parse(value, CultureInfo.InvariantCulture); break;
                }
                lines.Next++;
            }
            if (any) keys.Add(key);
            return new UnityEngine.AnimationCurve(keys.ToArray());
        }

        // ---- writing -------------------------------------------------------------------------------------------------

        public static string Write(object source)
        {
            var text = new StringBuilder();
            WriteFields(text, source, 2, false);
            return text.ToString();
        }

        private static void WriteFields(StringBuilder text, object source, int indent, bool listItem)
        {
            FieldInfo[] fields = source.GetType().GetFields(BindingFlags.Instance | BindingFlags.Public);
            Array.Sort(fields, (a, b) => a.MetadataToken.CompareTo(b.MetadataToken));
            foreach (FieldInfo f in fields)
            {
                if (f.DeclaringType == typeof(UnityEngine.Object)) continue; // m_Name is in the header
                text.Append(' ', listItem ? indent - 2 : indent).Append(listItem ? "- " : string.Empty).Append(f.Name).Append(':');
                listItem = false;
                WriteValue(text, f.FieldType, f.GetValue(source), indent, indent + f.Name.Length + 1);
            }
        }

        private static void WriteValue(StringBuilder text, Type type, object value, int indent, int column)
        {
            Type element = ElementType(type);
            if (element != null)
            {
                var items = (IList)value;
                if (element == typeof(int))
                {
                    text.Append(' ');
                    foreach (int i in items ?? Array.Empty<int>()) text.Append(Convert.ToHexString(BitConverter.GetBytes(i)).ToLowerInvariant());
                    text.Append('\n');
                    return;
                }
                if (items == null || items.Count == 0)
                {
                    text.Append(" []\n");
                    return;
                }
                text.Append('\n');
                foreach (object item in items)
                {
                    if (IsNested(element)) WriteFields(text, item, indent + 2, true);
                    else
                    {
                        text.Append(' ', indent).Append('-');
                        WriteValue(text, element, item, indent, indent + 1);
                    }
                }
            }
            else if (value is UnityEngine.AnimationCurve curve) WriteCurve(text, curve, indent + 2);
            else if (IsNested(type))
            {
                text.Append('\n');
                WriteFields(text, value ?? Activator.CreateInstance(type), indent + 2, false);
            }
            else if (type == typeof(string)) WriteString(text, (string)value ?? string.Empty, indent + 2, column);
            else text.Append(' ').Append(Scalar(type, value)).Append('\n');
        }

        private static string Scalar(Type type, object value)
        {
            if (typeof(UnityEngine.Object).IsAssignableFrom(type))
            {
                if (value == null) return EmptyReference;
                return ((UnityEngine.Object)value).AssetReference ?? throw new InvalidOperationException("a reference to an object that is not an asset");
            }
            switch (value)
            {
                case bool b: return b ? "1" : "0";
                case float f: return Number(f);
                case UnityEngine.Color c: return "{r: " + Number(c.r) + ", g: " + Number(c.g) + ", b: " + Number(c.b) + ", a: " + Number(c.a) + "}";
                case UnityEngine.Vector2 v: return "{x: " + Number(v.x) + ", y: " + Number(v.y) + "}";
                case Enum e: return Convert.ToInt32(e, CultureInfo.InvariantCulture).ToString(CultureInfo.InvariantCulture);
                case int i: return i.ToString(CultureInfo.InvariantCulture);
                default: throw new NotSupportedException("no YAML format for " + type);
            }
        }

        private static string Number(float f) => f.ToString("R", CultureInfo.InvariantCulture);

        private static void WriteCurve(StringBuilder text, UnityEngine.AnimationCurve curve, int indent)
        {
            string pad = new string(' ', indent);
            text.Append('\n').Append(pad).Append("serializedVersion: 2\n").Append(pad).Append("m_Curve:\n");
            foreach (UnityEngine.Keyframe k in curve.keys)
            {
                text.Append(pad).Append("- serializedVersion: 3\n");
                string[] lines =
                {
                    "time: " + Number(k.time), "value: " + Number(k.value), "inSlope: " + Number(k.inTangent),
                    "outSlope: " + Number(k.outTangent), "tangentMode: 0", "weightedMode: 0", "inWeight: 0", "outWeight: 0"
                };
                foreach (string line in lines) text.Append(pad).Append("  ").Append(line).Append('\n');
            }
            text.Append(pad).Append("m_PreInfinity: 2\n").Append(pad).Append("m_PostInfinity: 2\n").Append(pad).Append("m_RotationOrder: 4\n");
        }

        /// <summary>Plain, 'single' or "double" quoted like libyaml, folded at spaces after column 80.</summary>
        private static void WriteString(StringBuilder text, string value, int indent, int column)
        {
            const int bestWidth = 80;
            bool special = false;
            foreach (char c in value) special |= c < ' ' || c > '~';
            bool quoted = special || NeedsQuotes(value);
            text.Append(' ');
            column++;
            if (quoted)
            {
                text.Append(special ? '"' : '\'');
                column++;
            }
            for (int i = 0; i < value.Length; i++)
            {
                char c = value[i];
                bool edge = i == 0 || i == value.Length - 1;
                if (c == ' ' && column > bestWidth && !edge && value[i + 1] != ' ')
                {
                    text.Append('\n').Append(' ', indent);
                    column = indent;
                    continue;
                }
                string code = c.ToString();
                if (special)
                {
                    if (c == '"' || c == '\\') code = "\\" + c;
                    else if (c == '\n') code = "\\n";
                    else if (c == '\t') code = "\\t";
                    else if (c < ' ' || c > '~')
                        code = c < 256 ? "\\x" + ((int)c).ToString("X2", CultureInfo.InvariantCulture) : "\\u" + ((int)c).ToString("X4", CultureInfo.InvariantCulture);
                }
                else if (quoted && c == '\'') code = "''";
                text.Append(code);
                column += code.Length;
            }
            if (quoted) text.Append(special ? '"' : '\'');
            text.Append('\n');
        }

        private static bool NeedsQuotes(string s)
        {
            if (s.Length == 0) return false;
            if (s[0] == ' ' || s[s.Length - 1] == ' ' || s[s.Length - 1] == ':') return true;
            if ("#,[]{}&*!|>'\"%@`".IndexOf(s[0]) >= 0) return true;
            if ((s[0] == '-' || s[0] == '?' || s[0] == ':') && (s.Length == 1 || s[1] == ' ')) return true;
            if (s.StartsWith("---", StringComparison.Ordinal) || s.StartsWith("...", StringComparison.Ordinal)) return s.Length == 3 || s[3] == ' ';
            return s.Contains(": ") || s.Contains(" #");
        }

        private static Type ElementType(Type type)
        {
            if (type.IsArray) return type.GetElementType();
            return type.IsGenericType && type.GetGenericTypeDefinition() == typeof(List<>) ? type.GetGenericArguments()[0] : null;
        }

        private static bool IsNested(Type type) =>
            !type.IsPrimitive && !type.IsEnum && type != typeof(string) && !typeof(UnityEngine.Object).IsAssignableFrom(type)
            && type.Namespace != "UnityEngine";
    }
}
