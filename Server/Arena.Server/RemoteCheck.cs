using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Threading;
using Arena.Bots;
using Arena.Bots.Defs;
using Arena.Core.Input;
using Arena.Core.Modes;
using Arena.Net.Client;
using Arena.Net.Content;
using Arena.Net.Protocol;
using Arena.Net.Transport;

namespace Arena.Server
{
    /// <summary>
    /// <c>--check host[:port]</c>: is a server reachable and playable from here? One client of the game's own code goes the way of
    /// a player over real UDP — handshake (same protocol and content), queue, match — and plays a few seconds as a bot. Run it
    /// from another machine after an installation: a closed firewall port shows up only from outside.
    /// </summary>
    public static class RemoteCheck
    {
        private const long FrameMicros = 1000000L / 60L;
        private const long SearchBudgetMicros = 45000000L;
        private const long PlayMicros = 5000000L;
        private const int DefaultPort = 7777;

        public static bool Run(TextWriter output, ServerContent content, string target)
        {
            if (!TryParse(target, out string host, out int port)) return Fail(output, "bad address \"" + target + "\", expected host or host:port");
            IPAddress address;
            try
            {
                IPAddress[] found = Dns.GetHostAddresses(host);
                // The client's sockets are IPv4 first; an IPv6 address is used only when there is no other.
                address = Array.Find(found, a => a.AddressFamily == AddressFamily.InterNetwork) ?? found[0];
            }
            catch (Exception e) when (e is SocketException || e is ArgumentException || e is IndexOutOfRangeException)
            {
                return Fail(output, "\"" + host + "\" does not resolve");
            }

            ContentBundle bundle = content.Bundle;
            BotDifficultyDef difficulty = bundle.FindBotDifficulty(BotDifficulty.Novice) ?? bundle.BotDifficulties[0];
            var net = new NetClient(TransportSettings.CreateDefault(), content.Hash, new CryptoNetRandom());
            var lobby = new LobbyClient(net);
            var session = new MatchClientSession(net, bundle);
            var socket = new UdpDatagramSocket(new IPEndPoint(address, port));
            ClientBot bot = null;
            try
            {
                output.WriteLine("checking " + address + ":" + port + ", content " + ContentPackHeader.FormatHash(content.Hash));
                long start = NetClock.NowMicros();
                long playingSince = 0L;
                lobby.Search(socket, ModeKind.Acorns, 0, start);
                while (true)
                {
                    long now = NetClock.NowMicros();
                    net.Update(now);
                    lobby.Update(now);
                    int ticks = session.BeginFrame(now);
                    if (bot == null && session.HasStart) bot = new ClientBot(bundle.BotBehaviour, difficulty, session.OwnSlot, 1);
                    for (int t = 0; t < ticks; t++)
                    {
                        PlayerInput input = bot != null ? bot.Think(session.Presentation, session.Defs) : default;
                        session.Step(in input, now);
                    }
                    if (lobby.State == LobbyState.Failed) return Fail(output, Explain(lobby));
                    if (lobby.State == LobbyState.Rejected) return Fail(output, "the queue refused the search: " + lobby.QueueRejectReason);
                    if (playingSince == 0L && session.NewestServerTick > 0) playingSince = now;
                    if (playingSince != 0L && now - playingSince >= PlayMicros) break;
                    if (playingSince == 0L && now - start > SearchBudgetMicros) return Fail(output, "connected, but no match began (state " + lobby.State + ")");
                    Thread.Sleep((int)(FrameMicros / 1000L));
                }
                long seconds = PlayMicros / 1000000L;
                output.WriteLine("CHECK: OK, ping " + net.RttMicros / 1000L + " ms, a match runs, " + session.SnapshotsDecoded + " snapshots in "
                    + seconds + " s, prediction p99 " + session.Predictor.Errors.Percentile(0.99).ToString("0.000") + " cells");
                return true;
            }
            finally
            {
                if (session.HasStart) session.Leave();
                net.Update(NetClock.NowMicros());
                net.Disconnect();
                socket.Close();
            }
        }

        private static string Explain(LobbyClient lobby)
        {
            switch (lobby.ConnectRejectReason)
            {
                case RejectReason.VersionMismatch: return "the server runs another protocol version: install the build of this commit";
                case RejectReason.ContentMismatch: return "the server has other game data: install the build of this commit";
                case RejectReason.Maintenance: return "the server is in maintenance or stopping";
                case RejectReason.None:
                    return "no answer (" + lobby.DisconnectReason + "): is the server running, is UDP open in the VPS firewall and in the provider's panel?";
                default: return "the server refused the connection: " + lobby.ConnectRejectReason;
            }
        }

        private static bool Fail(TextWriter output, string reason)
        {
            output.WriteLine("CHECK: FAILED, " + reason);
            return false;
        }

        private static bool TryParse(string target, out string host, out int port)
        {
            port = DefaultPort;
            host = target;
            int colon = target.LastIndexOf(':');
            if (colon < 0 || target.IndexOf(':') != colon) return target.Length > 0; // no port, or a bare IPv6 address
            host = target.Substring(0, colon);
            return host.Length > 0 && int.TryParse(target.Substring(colon + 1), out port) && port > 0 && port <= ushort.MaxValue;
        }
    }
}
