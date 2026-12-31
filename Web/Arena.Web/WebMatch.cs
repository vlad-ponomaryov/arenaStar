using System;
using Arena.Bots;
using Arena.Bots.Defs;
using Arena.Core.Defs;
using Arena.Core.Input;
using Arena.Core.Math;
using Arena.Core.Modes;
using Arena.Core.Sim;
using Arena.Core.Sim.Events;
using Arena.Core.Sim.Systems;
using Arena.Core.State;
using Arena.Net.Content;

namespace Arena.Web
{
    /// <summary>
    /// One offline match in the browser: the player in slot 0, bots everywhere else. The same order as the Unity client's
    /// OfflineMatchDriver: bots write their inputs, the player's input is added, the simulation ticks. After every tick the
    /// state is copied to one float array that JavaScript reads directly (<see cref="FrameLayout"/>).
    /// </summary>
    internal sealed class WebMatch
    {
        public const int LocalSlot = 0;
        private const int TeamSize = 3;

        private readonly MatchSimulation _simulation;
        private readonly BotController _bots;
        private readonly PlayerInput[] _inputs = new PlayerInput[SimLimits.MaxFighters];
        private readonly bool _autopilot;

        public WebMatch(ContentBundle content, int mapIndex, ModeKind mode, int fighter, BotDifficulty difficulty, int seed, bool autopilot)
        {
            MatchDefs defs = content.CreateMatchDefs(mapIndex, mode);
            bool freeForAll = mode == ModeKind.LastBeast;
            var fighters = new int[freeForAll ? SimLimits.MaxFighters : TeamSize * 2];
            var isFixed = new bool[fighters.Length];
            fighters[LocalSlot] = fighter;
            isFixed[LocalSlot] = true;
            MatchSetupBuilder.PickRandomFighters(defs, fighters, isFixed, freeForAll ? 0 : TeamSize, seed);
            int level = content.Policy.FighterLevel;
            bool unlock = content.Policy.UnlockAllAbilities;
            MatchSetup setup = freeForAll
                ? MatchSetupBuilder.CreateFreeForAll(defs, fighters, level, unlock, seed)
                : MatchSetupBuilder.CreateTeams(defs, fighters, TeamSize, level, unlock, seed);
            _simulation = new MatchSimulation(defs, setup);
            _bots = new BotController(content.BotBehaviour);
            _autopilot = autopilot;
            BotDifficultyDef bot = content.FindBotDifficulty(difficulty);
            for (int i = 0; i < setup.SlotCount; i++)
                if (i != LocalSlot || autopilot) _bots.AddBot(i, bot, seed);
        }

        public MatchSimulation Simulation => _simulation;

        public void Tick(PlayerInput local)
        {
            int count = _simulation.FighterCount;
            for (int i = 0; i < count; i++) _inputs[i] = default;
            _bots.Update(_simulation.State, _simulation.Defs, _simulation.Events, _inputs);
            if (!_autopilot) _inputs[LocalSlot] = local;
            _simulation.Tick(_inputs);
        }

        public void Write(float[] o)
        {
            MatchState s = _simulation.State;
            ref ModeState m = ref s.Mode;
            int team = s.Fighters[LocalSlot].Team;
            o[0] = s.Tick;
            o[1] = (int)m.Phase;
            o[2] = m.CountdownTeam;
            o[3] = m.CountdownEndTick;
            o[4] = m.EndTick;
            o[5] = m.WinnerTeam;
            o[6] = m.Team0Acorns;
            o[7] = m.Team1Acorns;
            o[8] = m.AliveCount;
            o[9] = m.SafeMinX;
            o[10] = m.SafeMinY;
            o[11] = m.SafeMaxX;
            o[12] = m.SafeMaxY;
            o[13] = m.NextFogStepTick;
            o[14] = m.FogStep;
            o[15] = s.FighterCount;
            o[16] = _simulation.Defs.Mode == ModeKind.Acorns && m.IsEnded ? MvpCalculator.Compute(s, _simulation.Defs.Acorns) : -1;
            o[17] = m.NextSpawnTick;
            WriteAutoAim(o, 18, false);
            WriteAutoAim(o, 21, true);

            for (int i = 0; i < s.FighterCount; i++) WriteFighter(o, FrameLayout.Fighters + i * FrameLayout.FighterStride, s, i, team);

            int n = 0;
            for (int i = 0; i < s.Projectiles.Length; i++)
            {
                ref ProjectileState p = ref s.Projectiles[i];
                if (!p.Active) continue;
                int at = FrameLayout.Projectiles + n++ * FrameLayout.ProjectileStride;
                o[at] = i;
                o[at + 1] = p.SpawnTick;
                o[at + 2] = p.Owner;
                o[at + 3] = p.Team == team ? 1f : 0f;
                o[at + 4] = p.Position.X;
                o[at + 5] = p.Position.Y;
                o[at + 6] = p.Dir.X;
                o[at + 7] = p.Dir.Y;
                o[at + 8] = p.Radius;
                o[at + 9] = p.AbilityRef;
                o[at + 10] = p.DamagePercent;
            }
            o[24] = n;

            n = 0;
            for (int i = 0; i < s.Areas.Length; i++)
            {
                ref AreaState a = ref s.Areas[i];
                if (!a.Active || (a.Team != team && !a.IsVisibleTo(team))) continue;
                int at = FrameLayout.Areas + n++ * FrameLayout.AreaStride;
                o[at] = i;
                o[at + 1] = a.SpawnTick;
                o[at + 2] = a.Owner;
                o[at + 3] = a.Team == team ? 1f : 0f;
                o[at + 4] = a.Position.X;
                o[at + 5] = a.Position.Y;
                o[at + 6] = a.Origin.X;
                o[at + 7] = a.Origin.Y;
                o[at + 8] = a.Radius;
                o[at + 9] = a.AbilityRef;
                o[at + 10] = (int)a.Kind;
                o[at + 11] = a.ActivateTick;
                o[at + 12] = a.ExpireTick;
                o[at + 13] = a.Triggered ? 1f : 0f;
            }
            o[25] = n;

            n = 0;
            for (int i = 0; i < s.Pickups.Length; i++)
            {
                ref PickupState p = ref s.Pickups[i];
                if (!p.Active) continue;
                int at = FrameLayout.Pickups + n++ * FrameLayout.PickupStride;
                o[at] = i;
                o[at + 1] = p.SpawnTick;
                o[at + 2] = (int)p.Kind;
                o[at + 3] = p.Value;
                o[at + 4] = p.Position.X;
                o[at + 5] = p.Position.Y;
            }
            o[26] = n;

            n = 0;
            for (int i = 0; i < s.Boxes.Length; i++)
            {
                ref BoxState b = ref s.Boxes[i];
                if (!b.Active) continue;
                int at = FrameLayout.Boxes + n++ * FrameLayout.BoxStride;
                o[at] = b.Cell;
                o[at + 1] = b.Health;
            }
            o[27] = n;

            SimEventBuffer events = _simulation.Events;
            for (int i = 0; i < events.Count; i++)
            {
                ref readonly SimEvent e = ref events[i];
                int at = FrameLayout.Events + i * FrameLayout.EventStride;
                o[at] = (int)e.Type;
                o[at + 1] = e.Source;
                o[at + 2] = e.Target;
                o[at + 3] = e.Value;
                o[at + 4] = e.Position.X;
                o[at + 5] = e.Position.Y;
                o[at + 6] = e.Direction.X;
                o[at + 7] = e.Direction.Y;
                o[at + 8] = e.AbilityRef;
            }
            o[28] = events.Count;
        }

        // Where a quick tap would shoot now: found, x, y (the same auto-aim as in the simulation, D-007).
        private void WriteAutoAim(float[] o, int at, bool ult)
        {
            MatchState s = _simulation.State;
            ref FighterState f = ref s.Fighters[LocalSlot];
            FighterDef def = _simulation.Defs.Fighters[f.DefIndex];
            AbilityDef ability = ult && def.Ult != null ? def.Ult : def.Attack;
            o[at] = 0f;
            if (!f.Alive || ability == null || ability.UsesMoveDirection) return;
            int code = AbilitySystem.AutoAimTarget(s, _simulation.Defs.Rules, LocalSlot, ability, out Vec2 point);
            if (code == AimTargetCode.None) return;
            o[at] = 1f;
            o[at + 1] = point.X;
            o[at + 2] = point.Y;
        }

        private static void WriteFighter(float[] o, int at, MatchState s, int slot, int team)
        {
            ref FighterState f = ref s.Fighters[slot];
            ref FighterStats t = ref s.Stats[slot];
            o[at] = f.Alive ? 1f : 0f;
            o[at + 1] = f.DefIndex;
            o[at + 2] = f.Team;
            o[at + 3] = f.Position.X;
            o[at + 4] = f.Position.Y;
            o[at + 5] = f.Facing.X;
            o[at + 6] = f.Facing.Y;
            o[at + 7] = f.Velocity.X;
            o[at + 8] = f.Velocity.Y;
            o[at + 9] = f.Health;
            o[at + 10] = f.MaxHealth;
            o[at + 11] = f.Charges;
            o[at + 12] = f.ChargeProgressTicks;
            o[at + 13] = f.UltCharge;
            o[at + 14] = f.TrickUsesLeft;
            o[at + 15] = f.TrickReadyTick;
            o[at + 16] = f.CarriedAcorns;
            o[at + 17] = f.Berries;
            o[at + 18] = f.IsVisibleTo(team) ? 1f : 0f;
            o[at + 19] = f.InBush ? 1f : 0f;
            o[at + 20] = f.Invisible ? 1f : 0f;
            o[at + 21] = f.Stunned ? 1f : 0f;
            o[at + 22] = f.SpeedMul;
            o[at + 23] = f.DamageTakenMul;
            o[at + 24] = f.IsDashing ? 1f : 0f;
            o[at + 25] = f.RespawnTick;
            o[at + 26] = t.Kills;
            o[at + 27] = t.Deaths;
            o[at + 28] = t.DamageDealt;
            o[at + 29] = t.HealingDone;
            o[at + 30] = t.AcornsCollected;
            o[at + 31] = t.Place;
            o[at + 32] = f.BoostedShotsLeft;
            o[at + 33] = (f.VisibleToTeams & ~(1u << f.Team)) != 0 ? 1f : 0f;
        }
    }
}
