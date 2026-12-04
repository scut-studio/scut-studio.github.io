# Нектар motion (демо-концепт; основа: motionsites Honey Bee, код и структура 1 в 1)

Ассеты motionsites Honey Bee (автор дизайна), использованы в демо с разрешения пользователя; перед продажей реального сайта заменить своей пчелой (GPT Image -> Higgsfield image-to-3D).

| файл | что | источник |
|---|---|---|
| assets/bee.glb | 3D-пчела | cloudfront hf_20261017_132918_e8364d8f..., ассет автора |
| assets/wing.png | текстура крыла (на чёрном) | cloudfront hf_20261017_132814_3a56ac14..., ассет автора |
| assets/cosmos.png/.webp, hang, iris, passion | цветы (прозрачные PNG; webp сделаны ffmpeg) | cloudfront hf_*, ассеты автора |
| assets/hero_bg.png, s2_bg.png | фоны из промпта (сиреневые) | ассеты автора; в сборке НЕ используются |
| assets/hero_honey.jpg, s2_honey.jpg | те же фоны, сдвиг оттенка ffmpeg (hue) в медовый | наша обработка ассетов автора |
| lib/three.module.js, addons/ | three.js r160 (как в промпте), GLTFLoader, RoomEnvironment | npm three@0.160.0, MIT |
| fonts/ | Montserrat (в Poppins нет кириллицы), те же веса 300-800 | Google Fonts, OFL |
| phone/loop.mp4, poster.jpg, bee1-4.webp | петля 720x1280 и кадры пчелы, записаны record-phone.js из десктопной сцены | наш рендер |
| og.jpg | кадр Pexels (мёд с ложки) | Pexels License |
| photos/ | фото Pexels из прошлой сборки, в этой версии не использованы (все картинки промпта подошли по теме) | Pexels License |

Данные клиента (2ГИС, 2026-12-03): https://2gis.kz/almaty/firm/9429940000931135 : «Нектар», Макатаева 53, 1 этаж, Медеуский р-н; сегодня 09:00-18:00; тел. +7 727 273 75 42; WhatsApp +7 777 029 45 00; Instagram nectar_almaty (не просматривался); рейтинг 5,0 / 30 оценок / 19 отзывов; цены: горный 3000, разнотравье с подсолнухом 2700, гречишный 2500, мёд в сотах 3500, прополис 1000, воск 100 г 500, пыльца 100 г 1000 ₸.

Пересборка телефонных ассетов: `node record-phone.js .` (около 45 с). Скриншоты: `node shots.js`.
Каноническая ссылка и абсолютный og:image не заданы (нет домена); при публикации добавить.
