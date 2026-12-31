using System;
using Arena.Core.Defs;

namespace Arena.Balance
{
    /// <summary>Trial changes of a fighter's numbers in memory (the game data is not touched): what the simulator lets one turn.</summary>
    public static class FighterTuning
    {
        public static readonly string[] Names = { "health", "damage", "recharge", "recovery", "speed", "range", "ult", "ultDamage", "heal" };

        public static float Get(FighterDef f, string name)
        {
            switch (name)
            {
                case "health": return f.MaxHealth;
                case "damage": return Effect(f.Attack, EffectKind.Damage)?.Value ?? 0;
                case "heal": return Effect(f.Attack, EffectKind.Heal)?.Value ?? 0;
                case "recharge": return f.AttackRechargeTicks;
                case "recovery": return f.Attack.RecoveryTicks;
                case "speed": return f.MoveSpeed;
                case "range": return f.Attack.Range;
                case "ult": return f.UltChargeRequired;
                case "ultDamage": return Effect(f.Ult, EffectKind.Damage)?.Value ?? 0;
                default: throw new ArgumentException("Unknown number '" + name + "'");
            }
        }

        public static void Set(FighterDef f, string name, float value)
        {
            int whole = (int)MathF.Round(value);
            switch (name)
            {
                case "health": f.MaxHealth = Math.Max(1, whole); break;
                case "damage": Change(f.Attack, EffectKind.Damage, whole); break;
                case "heal": Change(f.Attack, EffectKind.Heal, whole); break;
                case "recharge": f.AttackRechargeTicks = Math.Max(1, whole); break;
                case "recovery": f.Attack.RecoveryTicks = Math.Max(0, whole); break;
                case "speed": f.MoveSpeed = Math.Max(0.1f, value); break;
                case "range": f.Attack.Range = Math.Max(0.5f, value); break;
                case "ult": f.UltChargeRequired = Math.Max(1, whole); break;
                case "ultDamage": Change(f.Ult, EffectKind.Damage, whole); break;
                default: throw new ArgumentException("Unknown number '" + name + "'");
            }
        }

        private static EffectDef Effect(AbilityDef a, EffectKind kind)
        {
            if (a == null) return null;
            for (int i = 0; i < a.Effects.Length; i++)
                if (a.Effects[i].Kind == kind) return a.Effects[i];
            return null;
        }

        private static void Change(AbilityDef a, EffectKind kind, int value)
        {
            EffectDef e = Effect(a, kind);
            if (e != null) e.Value = Math.Max(0, value);
        }
    }
}
