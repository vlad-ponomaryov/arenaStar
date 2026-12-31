using System;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.JavaScript;
using System.Text;
using Arena.Bots;
using Arena.Core.Defs;
using Arena.Core.Input;
using Arena.Core.Map;
using Arena.Core.Math;
using Arena.Core.Modes;
using Arena.Core.Sim;
using Arena.Net.Content;

namespace Arena.Web
{
    /// <summary>What JavaScript calls: load the content pack, describe it, start a match, tick it, read the frame.</summary>
    public static partial class Program
    {
        private static ContentBundle _content;
        private static WebMatch _match;
        private static readonly float[] Frame = new float[FrameLayout.Size];
        private static GCHandle _pin;

        public static void Main()
        {
            _pin = GCHandle.Alloc(Frame, GCHandleType.Pinned);
        }

        /// <summary>Byte address of the frame in the WebAssembly memory.</summary>
        [JSExport]
        internal static int FrameAddress() => (int)_pin.AddrOfPinnedObject();

        [JSExport]
        internal static string Load(byte[] pack)
        {
            _content = ContentPackReader.Read(pack, true, out ContentPackHeader header);
            return Describe();
        }

        [JSExport]
        internal static void Start(int map, int mode, int fighter, int difficulty, int seed, bool autopilot)
        {
            _match = new WebMatch(_content, map, (ModeKind)mode, fighter, (BotDifficulty)difficulty, seed, autopilot);
            _match.Write(Frame);
        }

        [JSExport]
        internal static void Tick(float moveX, float moveY, float aimX, float aimY, int buttons)
        {
            _match.Tick(new PlayerInput(new Vec2(moveX, moveY), new Vec2(aimX, aimY), (InputButtons)buttons));
            _match.Write(Frame);
        }

        private static string Describe()
        {
            var b = new StringBuilder(16384);
            b.Append("{\"rules\":{\"maxCharges\":").Append(_content.Rules.MaxCharges).Append("},\"layout\":{");
            Pair(b, "fighters", FrameLayout.Fighters); Pair(b, "fighterStride", FrameLayout.FighterStride);
            Pair(b, "projectiles", FrameLayout.Projectiles); Pair(b, "projectileStride", FrameLayout.ProjectileStride);
            Pair(b, "areas", FrameLayout.Areas); Pair(b, "areaStride", FrameLayout.AreaStride);
            Pair(b, "pickups", FrameLayout.Pickups); Pair(b, "pickupStride", FrameLayout.PickupStride);
            Pair(b, "boxes", FrameLayout.Boxes); Pair(b, "boxStride", FrameLayout.BoxStride);
            Pair(b, "events", FrameLayout.Events); Pair(b, "eventStride", FrameLayout.EventStride);
            Pair(b, "size", FrameLayout.Size); End(b);
            b.Append(",\"acorns\":{");
            Pair(b, "target", _content.Acorns.TargetAcorns); Pair(b, "hold", _content.Acorns.HoldTicks);
            Pair(b, "duration", _content.Acorns.DurationTicks); End(b);
            b.Append(",\"beast\":{");
            Pair(b, "boxHealth", _content.LastBeast.BoxHealth); Pair(b, "damagePercent", _content.LastBeast.BerryDamagePercent); End(b);
            b.Append(",\"fighters\":[");
            for (int i = 0; i < _content.Fighters.Length; i++)
            {
                FighterDef f = _content.Fighters[i];
                if (i > 0) b.Append(',');
                b.Append("{\"id\":\"").Append(f.Id).Append("\",");
                Pair(b, "health", f.MaxHealth); Pair(b, "speed", f.MoveSpeed); Pair(b, "radius", f.Radius);
                Pair(b, "recharge", f.AttackRechargeTicks); Pair(b, "ultCharge", f.UltChargeRequired);
                Ability(b, "attack", f.Attack); b.Append(','); Ability(b, "ult", f.Ult); b.Append(','); Ability(b, "trick", f.Trick);
                b.Append('}');
            }
            b.Append("],\"maps\":[");
            for (int i = 0; i < _content.Maps.Length; i++)
            {
                MapDef m = _content.Maps[i];
                if (i > 0) b.Append(',');
                b.Append("{\"id\":\"").Append(m.Id).Append("\",");
                Pair(b, "width", m.Width); Pair(b, "height", m.Height);
                Pair(b, "hollowX", m.HasHollow ? m.Hollow.Column : -1); Pair(b, "hollowY", m.HasHollow ? m.Hollow.Row : -1);
                b.Append("\"tiles\":\"");
                for (int t = 0; t < m.Tiles.Length; t++) b.Append((char)('0' + (int)m.Tiles[t]));
                b.Append("\",\"modes\":[");
                bool first = true;
                for (int k = 0; k < _content.ModeMaps.Length; k++)
                {
                    if (Array.IndexOf(_content.ModeMaps[k].MapIndices, i) < 0) continue;
                    if (!first) b.Append(',');
                    first = false;
                    b.Append((int)_content.ModeMaps[k].Mode);
                }
                b.Append("]}");
            }
            b.Append("],\"bots\":[");
            for (int i = 0; i < _content.BotDifficulties.Length; i++)
            {
                if (i > 0) b.Append(',');
                b.Append((int)_content.BotDifficulties[i].Difficulty);
            }
            return b.Append("]}").ToString();
        }

        private static void Ability(StringBuilder b, string name, AbilityDef a)
        {
            b.Append('"').Append(name).Append("\":");
            if (a == null)
            {
                b.Append("null");
                return;
            }
            b.Append('{');
            Pair(b, "delivery", (int)a.Delivery); Pair(b, "range", a.Range); Pair(b, "speed", a.ProjectileSpeed);
            Pair(b, "projectileRadius", a.ProjectileRadius); Pair(b, "count", a.ProjectileCount); Pair(b, "spread", a.SpreadDegrees);
            Pair(b, "cone", a.ConeAngleDegrees); Pair(b, "burst", a.BurstCount); Pair(b, "burstTicks", a.BurstIntervalTicks);
            Pair(b, "recovery", a.RecoveryTicks); Pair(b, "dash", a.DashDistance); Pair(b, "areaRadius", a.AreaRadius);
            Pair(b, "areaDelay", a.AreaDelayTicks); Pair(b, "areaDuration", a.AreaDurationTicks); Pair(b, "placed", (int)a.PlacedArea);
            Pair(b, "moveAim", a.UsesMoveDirection ? 1 : 0); Pair(b, "bounce", a.BounceCount); Pair(b, "pierce", a.PierceAll ? 99 : a.PierceCount);
            b.Append("\"effects\":[");
            for (int i = 0; i < a.Effects.Length; i++)
            {
                EffectDef e = a.Effects[i];
                if (i > 0) b.Append(',');
                b.Append('[').Append((int)e.Kind).Append(',').Append((int)e.Filter).Append(',').Append(e.Value).Append(',').Append(e.DurationTicks).Append(']');
            }
            b.Append("]}");
        }

        private static void Pair(StringBuilder b, string name, float value)
        {
            b.Append('"').Append(name).Append("\":").Append(value.ToString("0.####", CultureInfo.InvariantCulture)).Append(',');
        }

        private static void End(StringBuilder b)
        {
            b.Length--;
            b.Append('}');
        }
    }
}
