using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

namespace Arena.Headless
{
    /// <summary>
    /// The project's config assets by path, as <c>AssetDatabase</c> gives them: one object per asset, references resolved by GUID.
    /// Works on existing files only; the header (script, name, ids) stays as Unity wrote it.
    /// </summary>
    public static class AssetStore
    {
        private const string DataFolder = "Assets/_Project/Data";
        private const string LastHeaderLine = "  m_EditorClassIdentifier:";
        private const string TextAssetId = "4900000";

        private sealed class Asset
        {
            public string Path;
            public string Header;
            public string Committed;
            public UnityEngine.ScriptableObject Object;
            public string Text => Header + UnityYaml.Write(Object);
        }

        private static readonly Dictionary<string, UnityEngine.Object> Loaded = new Dictionary<string, UnityEngine.Object>();
        private static readonly List<Asset> Assets = new List<Asset>();
        private static Dictionary<string, string> _pathByGuid;

        /// <summary>False: <see cref="Save"/> only remembers the changes (<c>check</c>, tests).</summary>
        public static bool WriteFiles;

        public static UnityEngine.Object Load(string path, Type type)
        {
            if (Loaded.TryGetValue(path, out UnityEngine.Object known)) return known;
            if (!File.Exists(path)) return null;
            string guid = ReadGuid(path + ".meta");
            if (type == typeof(UnityEngine.TextAsset))
            {
                return Loaded[path] = new UnityEngine.TextAsset
                {
                    name = Path.GetFileNameWithoutExtension(path), bytes = File.ReadAllBytes(path), AssetReference = Reference(TextAssetId, guid, 3)
                };
            }

            string text = File.ReadAllText(path);
            int body = text.IndexOf('\n', text.IndexOf(LastHeaderLine, StringComparison.Ordinal)) + 1;
            // "  m_EditorClassIdentifier: Arena.Data::Arena.Data.FighterConfig"
            string className = text.Substring(0, body - 1);
            className = className.Substring(className.LastIndexOf(':') + 1).Trim();
            Type actual = typeof(Arena.Data.GameDatabase).Assembly.GetType(className, true);
            var asset = new Asset
            {
                Path = path, Header = text.Substring(0, body), Committed = text, Object = (UnityEngine.ScriptableObject)Activator.CreateInstance(actual)
            };
            asset.Object.name = Path.GetFileNameWithoutExtension(path);
            asset.Object.AssetReference = Reference("11400000", guid, 2);
            Loaded[path] = asset.Object; // before the fields: assets may refer to each other
            Assets.Add(asset);
            try
            {
                UnityYaml.Read(asset.Object, text.Substring(body).Split('\n'), Resolve);
            }
            catch (Exception e)
            {
                throw new InvalidDataException(path + ": " + e.Message, e);
            }
            return asset.Object;
        }

        /// <summary>Path of a loaded asset, or an empty string as in Unity.</summary>
        public static string PathOf(UnityEngine.Object asset)
        {
            foreach (KeyValuePair<string, UnityEngine.Object> pair in Loaded)
                if (ReferenceEquals(pair.Value, asset)) return pair.Key;
            return string.Empty;
        }

        public static void Forget(string path) => Loaded.Remove(path);

        /// <summary>Assets whose text differs from the file they were read from.</summary>
        public static List<string> Changed()
        {
            var changed = new List<string>();
            foreach (Asset a in Assets)
                if (a.Text != a.Committed) changed.Add(a.Path);
            return changed;
        }

        public static void Save()
        {
            if (!WriteFiles) return;
            foreach (Asset a in Assets)
            {
                string text = a.Text;
                if (text == a.Committed) continue;
                File.WriteAllText(a.Path, text, new UTF8Encoding(false));
                a.Committed = text;
                Console.WriteLine("written " + a.Path);
            }
        }

        /// <summary>
        /// Loads every config asset and re-encodes it. A field that a class got since the last save is a legitimate difference
        /// (Unity would add it too), so only the lines of the file must survive, in order.
        /// </summary>
        public static List<string> VerifyRoundTrip()
        {
            var broken = new List<string>();
            foreach (string file in Directory.GetFiles(DataFolder, "*.asset", SearchOption.AllDirectories))
                Load(file.Replace('\\', '/'), typeof(UnityEngine.ScriptableObject));
            foreach (Asset a in Assets)
            {
                string[] written = a.Text.Split('\n');
                int next = 0;
                foreach (string line in a.Committed.Split('\n'))
                {
                    while (next < written.Length && written[next] != line) next++;
                    if (next++ < written.Length) continue;
                    broken.Add(a.Path + ": cannot reproduce the line \"" + line.Trim() + "\"");
                    break;
                }
            }
            return broken;
        }

        private static object Resolve(string reference, Type type)
        {
            const string key = "guid: ";
            int start = reference.IndexOf(key, StringComparison.Ordinal) + key.Length;
            string guid = reference.Substring(start, reference.IndexOf(',', start) - start);
            if (typeof(UnityEngine.ScriptableObject).IsAssignableFrom(type) || type == typeof(UnityEngine.TextAsset))
            {
                _pathByGuid = _pathByGuid ?? IndexGuids();
                if (_pathByGuid.TryGetValue(guid, out string path)) return Load(path, type);
                throw new InvalidDataException("no asset with GUID " + guid);
            }
            // Meshes, materials, sounds: only the reference matters here.
            var asset = (UnityEngine.Object)Activator.CreateInstance(type);
            asset.AssetReference = reference;
            return asset;
        }

        private static Dictionary<string, string> IndexGuids()
        {
            var index = new Dictionary<string, string>();
            foreach (string meta in Directory.GetFiles(DataFolder, "*.meta", SearchOption.AllDirectories))
                index[ReadGuid(meta)] = meta.Substring(0, meta.Length - ".meta".Length).Replace('\\', '/');
            return index;
        }

        private static string ReadGuid(string metaPath)
        {
            foreach (string line in File.ReadLines(metaPath))
                if (line.StartsWith("guid: ", StringComparison.Ordinal)) return line.Substring("guid: ".Length).Trim();
            throw new InvalidDataException(metaPath + " has no guid");
        }

        private static string Reference(string fileId, string guid, int type) => "{fileID: " + fileId + ", guid: " + guid + ", type: " + type + "}";
    }
}
