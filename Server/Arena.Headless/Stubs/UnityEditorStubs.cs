// UnityEditor calls of DataSeeder / ContentPackExporter on top of AssetStore, and stand-ins for the editor classes of ours
// that need the real engine (importers, mixer builder).
using Arena.Headless;
using UnityEngine;

namespace UnityEditor
{
    public enum ImportAssetOptions { ForceUpdate }

    public static class AssetDatabase
    {
        public static T LoadAssetAtPath<T>(string path) where T : Object => AssetStore.Load(path, typeof(T)) as T;

        // A new asset needs a .meta with a GUID and import settings: only Unity may create it.
        public static void CreateAsset(Object asset, string path) =>
            throw new System.NotSupportedException(path + " does not exist: a new asset must be created in Unity (DataSeeder.SeedAll)");

        public static string GetAssetPath(Object asset) => AssetStore.PathOf(asset);
        public static void SaveAssets() => AssetStore.Save();
        public static void ImportAsset(string path, ImportAssetOptions options) => AssetStore.Forget(path);
    }

    public static class EditorUtility
    {
        public static void SetDirty(Object o) { }
    }
}

namespace Arena.Editor.Setup
{
    public static class ProjectConfigurator
    {
        public static void EnsureFolder(string path) { }
    }
}

namespace Arena.Editor.Audio
{
    /// <summary>Sounds and the mixer are seeded in Unity only; here the committed config is used as it is.</summary>
    public static class AudioDataSeeder
    {
        public const string AudioConfigPath = "Assets/_Project/Data/Audio/Audio.asset";

        public static Arena.Data.Audio.AudioConfig Seed() =>
            UnityEditor.AssetDatabase.LoadAssetAtPath<Arena.Data.Audio.AudioConfig>(AudioConfigPath);
    }
}
