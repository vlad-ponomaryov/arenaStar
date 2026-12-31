using Arena.Core.Sim;

namespace Arena.Web
{
    /// <summary>Offsets (in floats) of the frame that WebMatch.Write fills; Web/site/js/sim.js has the same numbers from <c>Describe</c>.</summary>
    internal static class FrameLayout
    {
        public const int HeaderSize = 32;
        public const int FighterStride = 36;
        public const int ProjectileStride = 12;
        public const int AreaStride = 14;
        public const int PickupStride = 6;
        public const int BoxStride = 2;
        public const int EventStride = 10;

        public const int Fighters = HeaderSize;
        public const int Projectiles = Fighters + SimLimits.MaxFighters * FighterStride;
        public const int Areas = Projectiles + SimLimits.MaxProjectiles * ProjectileStride;
        public const int Pickups = Areas + SimLimits.MaxAreas * AreaStride;
        public const int Boxes = Pickups + SimLimits.MaxPickups * PickupStride;
        public const int Events = Boxes + SimLimits.MaxBoxes * BoxStride;
        public const int Size = Events + SimLimits.MaxEvents * EventStride;
    }
}
