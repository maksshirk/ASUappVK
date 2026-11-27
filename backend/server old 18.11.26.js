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
            .select('vkUserId name last_name photoUrl photo200 unit user_group fakultet category')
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

// ====================== ЗАПУСК СЕРВЕРА ======================
const PORT = process.env.PORT || 5000;

app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 Backend сервер запущен на порту ${PORT}`);
    console.log(`🌐 Доступен по адресу: http://твой_IP:${PORT}`);
    console.log(`\n📌 Эндпоинты:`);
    console.log(`   POST → /api/save-user`);
    console.log(`   PUT  → /api/user/update`);
});