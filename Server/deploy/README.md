# Сервер Arena в интернете

Чтобы играть не только по Wi-Fi, серверу нужна машина с публичным адресом. Подойдёт самый дешёвый VPS: 100 матчей (600 игроков)
занимают меньше одного ядра и около 320 МБ памяти, трафик — примерно 12 Мбит/с. Выбор и оплата VPS — за человеком (Q-014).

## Установка

1. Взять VPS с **Ubuntu 24.04** (amd64 или arm64) в регионе ближе к игрокам. В панели провайдера открыть входящий **UDP 7777**.
2. Скачать пакет: GitHub → Actions → Server checks → последний зелёный запуск → артефакт `arena-server`.
   Или собрать самому: `dotnet publish Server/Arena.Server -c Release -o out/package`.
3. Скопировать на VPS, распаковать и запустить:
   ```
   unzip arena-server.zip -d arena-server
   sudo bash arena-server/install.sh
   ```
   Скрипт ставит .NET, создаёт пользователя `arena`, службу `arena-server` и сам играет пробный матч.
4. Проверить **с другой машины** (закрытый порт виден только снаружи), той же сборкой:
   ```
   dotnet Arena.Server.dll --check <адрес>
   ```
   `CHECK: OK` — можно играть. Иначе строка говорит, в чём дело: порт, версия или техработы.
5. Добавить адрес в игру: `DataSeeder.SeedNetConfig` → `c.Regions`, затем `Arena.Headless seed` (или `SeedAll` в Unity) и новый APK.

## Дальше

- **Обновить** — тот же `install.sh` из нового пакета. Идущие матчи доигрываются (до 3 минут), настройки и логи остаются.
  Прошлая версия лежит в `/opt/arena/app.old`. APK и сервер должны быть из одного коммита: иначе игра попросит обновиться.
- **Настройки** — `/opt/arena/config/server.json`, потом `sudo systemctl restart arena-server`.
- **Техработы** — `sudo touch /opt/arena/config/maintenance.flag`; удалить файл — снова открыто.
- **Лог** — `journalctl -u arena-server -f`, результаты матчей — `/opt/arena/logs/matches.jsonl`.
- **Метрики** — `ssh -L 7778:127.0.0.1:7778 <vps>`, затем http://127.0.0.1:7778/metrics. Наружу их не открывать.
