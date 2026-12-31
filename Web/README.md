# Arena в браузере (D-157)

Матчи против ботов на телефоне без установки: тот же код боя, что в Unity и на сервере, другой только рисующий слой.

| Папка | Что внутри |
| --- | --- |
| `Arena.Web/` | обёртка над `Arena.Core`, `Arena.Bots` и пакетом данных: C# → WebAssembly |
| `site/` | готовая страница: `index.html`, `js/` (рисование, интерфейс, касания, звук), `lib/` (three.js), `wasm/`, `assets.bin`, `content.bin` |
| `tools/pack_assets.py` | собирает `assets.bin` и `content.bin` из файлов репозитория (нужны numpy, Pillow, ffmpeg) |
| `tools/get_kaykit.py` | скачивает модели KayKit (CC0) из репозиториев автора; нужен один раз перед `pack_assets.py` |
| `tools/kaykit.py` | из каких частей KayKit составлены бойцы, их цвета, окружение и анимации |
| `tools/get_quaternius.py` | скачивает модели Quaternius (CC0) и два шрифта для стилей «Легенды» и «Комикс»; нужен один раз перед `pack_legends.py` |
| `tools/pack_legends.py`, `tools/legends.py`, `tools/simplify.mjs` | собирают `legends.bin`: бойцы, движения, окружение (нужны numpy, Pillow, node с пакетом `meshoptimizer`, папка с ним в `MESHOPT`) |

- **Стили (D-158):** список в `site/js/styles.js`, материалы `paint.js`, арены `realm.js`, сцена меню `shrine.js`, интерфейс и слова `skins.js`; мультяшный стиль рисуют `look.js` и `map.js`.
- **WebAssembly** собирает `.github/workflows/web-build.yml` (`dotnet publish -c Release Web/Arena.Web`, SDK 10 с `wasm-tools`). Пока ветка в работе,
  задание `store` кладёт результат в `site/wasm`; перед вливанием в main его можно убрать.
- **После смены чисел** в `DataSeeder` и пересоздания `ArenaContent.bytes` запустить `python3 Web/tools/pack_assets.py`: он обновит `content.bin`.
- **Проверить у себя:** `python3 -m http.server -d Web/site` и открыть адрес в браузере.
- **Медленный телефон:** страница сама снижает разрешение, затем упрощает тени.
