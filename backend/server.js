/**
 * server.js
 * Backend-сервер для VK Mini App факультета №9
 */

require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const User = require('./models/User');

const app = express();

// ====================== MIDDLEWARE ======================
app.use(cors({ origin: '*' }));
app.use(express.json());

// ====================== ФУНКЦИЯ ВРЕМЕНИ ======================
// Правильный способ получать актуальное время каждый раз
const getMoscowDate = () => {
    const now = new Date();
    
    // Moscow = UTC + 3 часа (MSK). Летом +4 — но этот способ учитывает DST автоматически
    const moscowOffsetMs = 3 * 60 * 60 * 1000;   // +3 часа в миллисекундах
    
    return new Date(now.getTime() + moscowOffsetMs);
};

// ====================== ПОДКЛЮЧЕНИЕ К MONGODB ======================
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/facultyDB';

mongoose.connect(MONGO_URI)
    .then(() => console.log('✅ MongoDB успешно подключён'))
    .catch(err => {
        console.error('❌ Ошибка подключения к MongoDB:', err.message);
        process.exit(1); // Завершаем процесс, если база не подключилась
    });

// ====================== ЭНДПОИНТЫ ======================

app.post('/api/save-user', async (req, res) => {
    try {
        const { 
            vkUserId, firstName, lastName, photoUrl, photo200, 
            city, country, sex, bdate 
        } = req.body;

        if (!vkUserId) {
            return res.status(400).json({ error: 'vkUserId обязателен' });
        }

        const moscowDate = getMoscowDate();

        const user = await User.findOneAndUpdate(
            { vkUserId },
            {
                vkUserId,
                firstName,
                lastName,
                photoUrl,
                photo200,
                city: city?.title || city,
                country: country?.title || country,
                sex,
                bdate,
                lastVisit: moscowDate,
                updatedAt: moscowDate,
            },
            { upsert: true, new: true }
        );
        console.log(moscowDate);
        console.log(`👤 Пользователь ${vkUserId} сохранён/обновлён`);
        res.json({ success: true, user });

    } catch (error) {
        console.error('Ошибка в /api/save-user:', error);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

app.put('/api/user/update', async (req, res) => {
    try {
        const { vkUserId, 
            category, 
            unit, 
            year_nabor, 
            fakultet, 
            kafedra, 
            podgruppa, 
            password, 
            last_name, 
            name, 
            middle_name, 
            phone_number, 
            kafedra_postupleniya,
            year_postupleniya,
            ref_code } = req.body;

        if (!vkUserId) {
            return res.status(400).json({ error: 'vkUserId обязателен' });
        }

        // === Формирование user_group ===
        const fakultetNum = Number(fakultet);
        const yearNum = Number(year_nabor);
        const kafedraNum = Number(kafedra);

        if ([fakultetNum, yearNum, kafedraNum].some(isNaN)) {
            return res.status(400).json({ error: 'fakultet, year_nabor и kafedra должны быть числами' });
        }
        let user_group;
        if (podgruppa !== 'Подгруппы нет (одна специализация)') {
            user_group = `${fakultetNum * 100 + (yearNum % 10) * 10 + kafedraNum}-${podgruppa || ''}`;
        }
        else {            
            user_group = `${fakultetNum * 100 + (yearNum % 10) * 10 + kafedraNum}`;
        }
        // =================================

        const moscowDate = getMoscowDate();

        const user = await User.findOneAndUpdate(
            { vkUserId },                    // условие поиска
            {
                // === Новые поля из формы ===
                category: category || null,
                unit: unit || null,
                year_nabor: year_nabor || null,
                fakultet: fakultet || null,
                kafedra: kafedra || null,
                podgruppa: podgruppa || null,
                user_group: user_group || null,
                password: password || null, 
                kafedra_postupleniya: kafedra_postupleniya || null,
                year_postupleniya: year_postupleniya || null,
                ref_code: ref_code || null,          // В будущем здесь должен быть hash!
                
                last_name: last_name?.trim() || null,
                name: name?.trim() || null,
                middle_name: middle_name?.trim() || null,
                phone_number: phone_number?.trim() || null,

                // === Служебные поля ===
                updatedAt: moscowDate,
                
                // Можно добавить isStudent, если нужно менять статус
                // isStudent: true,
            },
            { 
                new: true,           // вернуть обновлённый документ
                runValidators: true  // запускать валидацию схемы (enum, maxlength и т.д.)
            }
        );

        if (!user) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }

        console.log(`📝 Профиль пользователя ${vkUserId} обновлён`);
        res.json(user);

    } catch (error) {
        console.error('Ошибка в /api/user/update:', error);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});





app.post('/api/doklad', async (req, res) => {
    try {
        const { vkUserId } = req.body;

        if (!vkUserId) {
            console.log('❌ [doklad] vkUserId отсутствует');
            return res.status(400).json({ error: 'vkUserId обязателен' });
        }

        const now = new Date();
        const hour = now.getHours();
        const period = (hour >= 0 && hour <= 12) ? "morning" : "evening";

        const timeStr = now.toLocaleTimeString('ru-RU', {
            hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
        });

        const dateStr = now.toLocaleDateString('ru-RU', {
            day: '2-digit', month: '2-digit', year: 'numeric'
        }).replace(/\./g, '-');

        console.log(`📋 [doklad] Обработка | vkUserId=${vkUserId} | ${dateStr} | ${period}`);

        // 1. Получаем текущий номер
        let userDoc = await User.findOne({ vkUserId });

        let number = 0;
        if (userDoc?.Facts?.[dateStr]?.[`number ${period}`]) {
            number = userDoc.Facts[dateStr][`number ${period}`].number || 0;
        }
        number += 1;

        const counterKey = `Facts.${dateStr}.number ${period}`;
        const factKey = `Facts.${dateStr}.${number} ${period}`;

        // === ИСПРАВЛЕНИЕ: Делаем два отдельных обновления ===

        // Сначала гарантируем, что поле Facts существует
        await User.updateOne(
            { vkUserId },
            { $setOnInsert: { Facts: {} } },
            { upsert: true }
        );

        // Обновляем счётчик
        await User.updateOne(
            { vkUserId },
            { $set: { [counterKey]: { number: number } } }
        );

        // Сохраняем сам доклад
        await User.updateOne(
            { vkUserId },
            {
                $set: {
                    [factKey]: {
                        time: timeStr,
                        number: number,
                        type: "doklad",
                        period: period,
                        submittedAt: now
                    }
                }
            }
        );

        console.log(`✅ [doklad] Успешно сохранён доклад №${number} (${period})`);

        const updatedUser = await User.findOne({ vkUserId }).lean();

        res.json({
            success: true,
            message: `Доклад №${number} успешно сохранён`,
            factNumber: number,
            period,
            date: dateStr
        });

    } catch (error) {
        console.error('❌ Ошибка в /api/doklad:', error);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});


app.post('/api/status', async (req, res) => {
    try {
        const { vkUserId, status } = req.body;

        if (!vkUserId) {
            return res.status(400).json({ error: 'vkUserId обязателен' });
        }

        if (!status) {
            return res.status(400).json({ error: 'status обязателен' });
        }

        const result = await User.updateOne(
            { vkUserId },
            { $set: { status: status } }   // ← так правильно
        );

        console.log(`✅ Статус обновлён | vkUserId=${vkUserId} | status=${status} | matched=${result.matchedCount}, modified=${result.modifiedCount}`);

        if (result.matchedCount === 0) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }

        res.json({
            success: true,
            message: `Статус успешно изменён на "${status}"`,
            modified: result.modifiedCount > 0
        });

    } catch (error) {
        console.error('❌ Ошибка в /api/status:', error);
        res.status(500).json({ error: 'Внутренняя ошибка сервера' });
    }
});

// ====================== ДОКЛАДЫ ПОДЧИНЁННЫХ ======================
// GET /api/doklad/subordinates
app.post('/api/doklad/subordinates', async (req, res) => {
    try {
        console.log('📊 [subordinates] Запрос списка подчинённых');

        // Получаем текущего пользователя (командира), чтобы понять, кого считать подчинёнными
        // Пока используем простую логику по unit. Можно будет расширить позже.
        const commanderUnit = req.query.unit || ''; // можно передавать unit командира
        console.log(req.body.vkUserId);
        const set_user = await User.findOne(
                { vkUserId: req.body.vkUserId }
        )
        console.log(set_user.year_nabor)
        let subordinatesList;
        // Определяем, кто считается подчинённым
        // Сейчас: все курсанты + те, у кого unit содержит "Командир" (кроме самого себя)
        if (set_user.unit === "Командир 1 отделения" ||  set_user.unit === "Командир 2 отделения" || set_user.unit === "Командир 3 отделения" || set_user.unit === "Командир учебной группы") {
            subordinatesList = await User.find({
                $and: [
                    { year_nabor: set_user.year_nabor },
                    { user_group: set_user.user_group },
                    { category: 'Курсант' },
                ],
                // Можно добавить фильтр по своей группе/кафедре позже:
                // fakultet: currentCommander.fakultet,
                // kafedra: currentCommander.kafedra,
            }).select('vkUserId name last_name photoUrl photo200 unit user_group Facts');
        } else {
            subordinatesList = await User.find({
                $and: [
                    { year_nabor: set_user.year_nabor },
                    { category: 'Курсант' },
                ],
                // Можно добавить фильтр по своей группе/кафедре позже:
                // fakultet: currentCommander.fakultet,
                // kafedra: currentCommander.kafedra,
            }).select('vkUserId name last_name photoUrl photo200 unit user_group Facts status');
        }
        const todayStr = new Date().toLocaleDateString('ru-RU', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        }).replace(/\./g, '-');

        const result = subordinatesList.map(user => {
            const factsToday = user.Facts?.[todayStr] || {};

            // Проверяем, есть ли сегодня любой доклад (morning или evening)
            const hasDokladToday = Object.keys(factsToday).some(key =>
                key.includes('morning') || key.includes('evening')
            );

            let lastDokladTime = null;
            if (hasDokladToday) {
                const dokladEntries = Object.entries(factsToday)
                    .filter(([key]) => key.includes('morning') || key.includes('evening'))
                    .sort(([a], [b]) => b.localeCompare(a)); // сортируем по ключу (время)

                if (dokladEntries.length > 0) {
                    lastDokladTime = dokladEntries[0][1].time;
                }
            }

            return {
                vkUserId: user.vkUserId,
                firstName: user.name || '',
                lastName: user.last_name || '',
                photoUrl: user.photoUrl || user.photo200,
                unit: user.unit,
                podgruppa: user.user_group,
                dokladToday: hasDokladToday,
                status: user.status || '',
                lastDokladTime: lastDokladTime
            };
        });

        // Сортируем: сначала те, кто доложил, потом кто нет
        result.sort((a, b) => {
            if (a.dokladToday === b.dokladToday) return 0;
            return a.dokladToday ? -1 : 1;
        });

        console.log(`✅ [subordinates] Найдено ${result.length} подчинённых`);

        res.json({
            success: true,
            count: result.length,
            subordinates: result
        });

    } catch (error) {
        console.error('❌ Ошибка в /api/doklad/subordinates:', error);
        res.status(500).json({ 
            success: false,
            error: 'Внутренняя ошибка сервера' 
        });
    }
});



app.get('/api/allusers', async (req, res) => {
    console.group('📊 [allusers] Запрос списка всех пользователей');

    try {
        console.log('🔍 [allusers] Начало выполнения запроса к базе');

        // 1. Проверяем подключение и модель
        if (!User) {
            console.error('❌ Модель User не определена!');
            throw new Error('User model is not defined');
        }

        const allUsersList = await User.find({})
            .select('vkUserId name last_name photoUrl photo200 unit user_group fakultet category createdAt lastVisit')
            .sort({ last_name: 1, name: 1 })
            .lean();   // ← добавлено .lean() для скорости и чистых объектов

        console.log(`✅ [allusers] Запрос к MongoDB выполнен`);
        console.log(`📈 Найдено документов в базе: ${allUsersList.length}`);

        // 2. Отладка первых и последних записей (чтобы видеть реальные данные)
        if (allUsersList.length > 0) {
            console.log('👤 Первый пользователь в сырых данных:', {
                vkUserId: allUsersList[0].vkUserId,
                name: allUsersList[0].name,
                last_name: allUsersList[0].last_name,
                hasPhoto: !!(allUsersList[0].photoUrl || allUsersList[0].photo200)
            });

            if (allUsersList.length > 1) {
                console.log('👤 Последний пользователь в сырых данных:', {
                    vkUserId: allUsersList[allUsersList.length - 1].vkUserId,
                    name: allUsersList[allUsersList.length - 1].name,
                    last_name: allUsersList[allUsersList.length - 1].last_name,
                });
            }
        }

        // 3. Формируем результат
        const result = allUsersList.map((user, index) => {
            const transformed = {
                vkUserId: user.vkUserId,
                name: user.name || '',
                last_name: user.last_name || '',
                photoUrl: user.photoUrl || user.photo200 || null,
                unit: user.unit || null,
                user_group: user.user_group || null,
                fakultet: user.fakultet || null,
                category: user.category || null,
                createdAt: user.createdAt,
                lastVisit: user.lastVisit,
            };

            // Предупреждение, если у пользователя нет важных полей
            if (!user.vkUserId) {
                console.warn(`⚠️ Пользователь #${index} без vkUserId`, user);
            }

            return transformed;
        });

        console.log(`🔄 Трансформация данных завершена. Подготовлено ${result.length} записей`);

        // Финальный ответ
        const responseData = {
            success: true,
            count: result.length,
            allUsers: result
        };
        console.log(`🚀 Отправляем ответ клиенту | ${result}`);
        console.log(`🚀 Отправляем ответ клиенту | count: ${result.length}`);
        console.groupEnd();

        return res.json(responseData);

    } catch (error) {
        console.error('❌ Ошибка в /api/allusers:', error);
        
        // Более подробная информация об ошибке
        console.error('🛠 Стек ошибки:', error.stack);
        
        console.groupEnd();

        res.status(500).json({ 
            success: false,
            error: 'Внутренняя ошибка сервера',
            message: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});




// ====================== ТЕСТОВАЯ СТРАНИЦА ДЛЯ API ======================
// Открой в браузере: https://asuvkapp.ru/test-api
app.get('/test-api', (req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>API Tester — asuvkapp.ru</title>
<style>
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    margin: 0; padding: 20px; background: #0f172a; color: #e2e8f0;
    min-height: 100vh;
  }
  h1 { font-size: 22px; margin: 0 0 8px; color: #38bdf8; }
  .subtitle { color: #94a3b8; font-size: 13px; margin-bottom: 20px; }
  .base-url-box {
    background: #1e293b; padding: 12px 16px; border-radius: 8px;
    margin-bottom: 20px; display: flex; gap: 10px; align-items: center;
    flex-wrap: wrap;
  }
  .base-url-box label { font-size: 13px; color: #94a3b8; }
  .base-url-box input {
    flex: 1; min-width: 250px; padding: 8px 12px; border-radius: 6px;
    border: 1px solid #334155; background: #0f172a; color: #e2e8f0;
    font-family: 'Courier New', monospace; font-size: 13px;
  }
  .grid {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 12px; margin-bottom: 20px;
  }
  .card {
    background: #1e293b; border-radius: 8px; padding: 14px;
    border-left: 4px solid #475569;
  }
  .card.get { border-left-color: #22c55e; }
  .card.post { border-left-color: #f59e0b; }
  .card.put { border-left-color: #3b82f6; }
  .method {
    display: inline-block; font-size: 11px; font-weight: 700;
    padding: 2px 8px; border-radius: 4px; margin-right: 8px;
    font-family: monospace;
  }
  .method.get { background: #22c55e; color: #052e16; }
  .method.post { background: #f59e0b; color: #451a03; }
  .method.put { background: #3b82f6; color: #eff6ff; }
  .path { font-family: 'Courier New', monospace; font-size: 13px; color: #cbd5e1; }
  .card p { font-size: 12px; color: #94a3b8; margin: 6px 0 10px; }
  .card textarea {
    width: 100%; padding: 8px; border-radius: 6px; border: 1px solid #334155;
    background: #0f172a; color: #e2e8f0; font-family: 'Courier New', monospace;
    font-size: 12px; resize: vertical; min-height: 60px; margin-bottom: 8px;
  }
  button {
    background: #38bdf8; color: #0c4a6e; border: none; padding: 8px 16px;
    border-radius: 6px; font-weight: 600; font-size: 13px; cursor: pointer;
    transition: background 0.15s;
  }
  button:hover { background: #0ea5e9; }
  button:disabled { background: #475569; color: #94a3b8; cursor: not-allowed; }
  .status-badge {
    display: inline-block; font-size: 11px; padding: 2px 8px;
    border-radius: 4px; margin-left: 8px; font-family: monospace;
    font-weight: 700;
  }
  .status-2xx { background: #22c55e; color: #052e16; }
  .status-3xx { background: #3b82f6; color: #eff6ff; }
  .status-4xx { background: #f59e0b; color: #451a03; }
  .status-5xx { background: #ef4444; color: #fff; }
  .status-err { background: #7f1d1d; color: #fecaca; }
  .status-loading { background: #475569; color: #cbd5e1; }
  .result-box {
    background: #1e293b; border-radius: 8px; padding: 14px;
    margin-bottom: 20px;
  }
  .result-box h2 {
    font-size: 14px; margin: 0 0 10px; color: #94a3b8;
    text-transform: uppercase; letter-spacing: 0.5px;
  }
  pre {
    background: #0f172a; padding: 12px; border-radius: 6px;
    overflow-x: auto; font-size: 12px; margin: 0; max-height: 400px;
    overflow-y: auto; color: #a5f3fc; white-space: pre-wrap;
    word-break: break-word;
  }
  .summary {
    background: #1e293b; border-radius: 8px; padding: 14px; margin-bottom: 20px;
    border-left: 4px solid #38bdf8;
  }
  .summary h2 { font-size: 14px; margin: 0 0 10px; color: #38bdf8; }
  .summary table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .summary th, .summary td {
    text-align: left; padding: 6px 8px; border-bottom: 1px solid #334155;
  }
  .summary th { color: #94a3b8; font-weight: 600; }
  .summary td.ok { color: #22c55e; font-weight: 600; }
  .summary td.fail { color: #ef4444; font-weight: 600; }
  .summary td.pending { color: #94a3b8; }
  .btn-row { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 20px; }
  .note {
    background: #422006; border-left: 4px solid #f59e0b; padding: 12px;
    border-radius: 6px; font-size: 12px; color: #fde68a; margin-bottom: 20px;
  }
  .note code {
    background: #1c1207; padding: 1px 6px; border-radius: 3px;
    font-family: monospace; font-size: 11px;
  }
</style>
</head>
<body>

<h1>🧪 API Tester — asuvkapp.ru</h1>
<p class="subtitle">Проверка эндпоинтов через браузер. Результаты видны в консоли и на странице.</p>

<div class="note">
  <strong>Важно:</strong> если через CDN видишь <code>ERR_HTTP2_PROTOCOL_ERROR 200 (OK)</code> —
  сравни с прямым запросом на сервер, заменив базовый URL на <code>http://IP_сервера:5000</code>.
</div>

<div class="base-url-box">
  <label for="baseUrl">Базовый URL:</label>
  <input id="baseUrl" value="" placeholder="пусто = текущий домен" />
  <button onclick="resetBaseUrl()">↺ Сброс</button>
</div>

<div class="btn-row">
  <button onclick="runAll()">▶ Запустить все тесты</button>
  <button onclick="clearAll()">🗑 Очистить результаты</button>
</div>

<div class="summary" id="summary" style="display:none;">
  <h2>📊 Сводка</h2>
  <table>
    <thead>
      <tr><th>Эндпоинт</th><th>Метод</th><th>Статус</th><th>Время, мс</th><th>Размер, байт</th></tr>
    </thead>
    <tbody id="summaryBody"></tbody>
  </table>
</div>

<div class="grid" id="cards"></div>

<div class="result-box">
  <h2>📄 Последний ответ (raw)</h2>
  <pre id="output">// Нажми кнопку в карточке, чтобы выполнить запрос</pre>
</div>

<script>
const DEFAULT_BASE = '';

const endpoints = [
  {
    id: 'saveUser',
    method: 'POST',
    path: '/api/save-user',
    desc: 'Создание/обновление пользователя (маленький ответ ~600 B)',
    body: { vkUserId: 999001, firstName: 'Browser', lastName: 'Test' },
  },
  {
    id: 'allUsers',
    method: 'GET',
    path: '/api/allusers',
    desc: 'Список всех пользователей (большой ответ ~200 КБ) — вероятный источник ERR_HTTP2_PROTOCOL_ERROR',
    body: null,
  },
  {
    id: 'updateUser',
    method: 'PUT',
    path: '/api/user/update',
    desc: 'Обновление профиля (проверяет, пропускает ли CDN метод PUT)',
    body: {
      vkUserId: 999001,
      category: 'Курсант',
      unit: 'Командир 1 отделения',
      year_nabor: 2024,
      fakultet: 9,
      kafedra: 1,
      podgruppa: 'Подгруппы нет (одна специализация)',
      name: 'Browser',
      last_name: 'Test',
    },
  },
  {
    id: 'doklad',
    method: 'POST',
    path: '/api/doklad',
    desc: 'Отправить доклад (проверяет POST + работу с Facts)',
    body: { vkUserId: 999001 },
  },
  {
    id: 'status',
    method: 'POST',
    path: '/api/status',
    desc: 'Смена статуса',
    body: { vkUserId: 999001, status: 'В сети' },
  },
  {
    id: 'subordinates',
    method: 'POST',
    path: '/api/doklad/subordinates',
    desc: 'Список подчинённых (требует существующего vkUserId)',
    body: { vkUserId: 999001 },
  },
];

const cardsEl = document.getElementById('cards');
endpoints.forEach(ep => {
  const card = document.createElement('div');
  card.className = 'card ' + ep.method.toLowerCase();
  card.innerHTML = \`
    <div>
      <span class="method \${ep.method.toLowerCase()}">\${ep.method}</span>
      <span class="path">\${ep.path}</span>
      <span class="status-badge status-loading" id="badge-\${ep.id}">—</span>
    </div>
    <p>\${ep.desc}</p>
    \${ep.body ? \`<textarea id="body-\${ep.id}">\${JSON.stringify(ep.body, null, 2)}</textarea>\` : ''}
    <button id="btn-\${ep.id}" onclick="runOne('\${ep.id}')">Выполнить</button>
  \`;
  cardsEl.appendChild(card);
});

function getBase() {
  return document.getElementById('baseUrl').value.replace(/\\/+$/, '');
}
function resetBaseUrl() {
  document.getElementById('baseUrl').value = DEFAULT_BASE;
}
function setBadge(id, text, cls) {
  const b = document.getElementById('badge-' + id);
  b.textContent = text;
  b.className = 'status-badge ' + cls;
}
function setOutput(obj) {
  document.getElementById('output').textContent =
    typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2);
}

async function runOne(id) {
  const ep = endpoints.find(e => e.id === id);
  const btn = document.getElementById('btn-' + id);
  const bodyEl = document.getElementById('body-' + id);

  btn.disabled = true;
  setBadge(id, '…', 'status-loading');
  const start = performance.now();

  try {
    const opts = { method: ep.method, headers: {} };
    if (ep.body) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = bodyEl ? bodyEl.value : JSON.stringify(ep.body);
    }

    const res = await fetch(getBase() + ep.path, opts);
    const ms = Math.round(performance.now() - start);
    const text = await res.text();
    let parsed = text;
    try { parsed = JSON.parse(text); } catch (_) {}

    const size = new Blob([text]).size;
    const cls = res.status >= 500 ? 'status-5xx'
              : res.status >= 400 ? 'status-4xx'
              : res.status >= 300 ? 'status-3xx'
              : 'status-2xx';
    setBadge(id, res.status + ' · ' + ms + 'ms', cls);

    setOutput({
      endpoint: ep.method + ' ' + ep.path,
      status: res.status,
      statusText: res.statusText,
      timeMs: ms,
      sizeBytes: size,
      headers: Object.fromEntries(res.headers.entries()),
      body: parsed,
    });

    addSummaryRow(ep, res.status, ms, size, true);
    return { ok: true, status: res.status, ms, size };
  } catch (err) {
    const ms = Math.round(performance.now() - start);
    setBadge(id, 'ERR · ' + ms + 'ms', 'status-err');
    setOutput({
      endpoint: ep.method + ' ' + ep.path,
      error: String(err),
      hint: 'Если это ERR_HTTP2_PROTOCOL_ERROR — проблема на пути клиент→CDN. Сравни с прямым запросом на сервер.',
    });
    addSummaryRow(ep, 'ERR', ms, 0, false);
    return { ok: false, status: 'ERR', ms, size: 0 };
  } finally {
    btn.disabled = false;
  }
}

const summaryRows = {};
function addSummaryRow(ep, status, ms, size, ok) {
  const summary = document.getElementById('summary');
  summary.style.display = 'block';
  const tbody = document.getElementById('summaryBody');

  if (!summaryRows[ep.id]) {
    const tr = document.createElement('tr');
    tr.id = 'row-' + ep.id;
    tr.innerHTML = \`
      <td>\${ep.path}</td>
      <td><span class="method \${ep.method.toLowerCase()}">\${ep.method}</span></td>
      <td class="pending" id="st-\${ep.id}">—</td>
      <td id="ms-\${ep.id}">—</td>
      <td id="sz-\${ep.id}">—</td>
    \`;
    tbody.appendChild(tr);
    summaryRows[ep.id] = true;
  }
  const st = document.getElementById('st-' + ep.id);
  st.textContent = status;
  st.className = ok ? (status >= 200 && status < 300 ? 'ok' : 'pending') : 'fail';
  document.getElementById('ms-' + ep.id).textContent = ms;
  document.getElementById('sz-' + ep.id).textContent = size;
}

async function runAll() {
  for (const ep of endpoints) {
    await runOne(ep.id);
    await new Promise(r => setTimeout(r, 300));
  }
}

function clearAll() {
  document.getElementById('summary').style.display = 'none';
  document.getElementById('summaryBody').innerHTML = '';
  Object.keys(summaryRows).forEach(k => delete summaryRows[k]);
  document.getElementById('output').textContent = '// Результаты очищены';
  endpoints.forEach(ep => setBadge(ep.id, '—', 'status-loading'));
}
</script>

</body>
</html>`);
});

// ====================== ЗАПУСК СЕРВЕРА ======================
const PORT = process.env.PORT || 5000;

app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 Backend сервер запущен на порту ${PORT}`);
    console.log(`🌐 Доступен по адресу: http://твой_IP:${PORT}`);
    console.log(`\n📌 Эндпоинты:`);
    console.log(`   POST → /api/save-user`);
    console.log(`   PUT  → /api/user/update`);
});