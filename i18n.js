// Russian is the source language; English strings are looked up by the Russian text.
// Default: Russian for CIS countries (time zone or browser region), English elsewhere.
// A choice made with the switcher is remembered and always wins.
export const LANG_KEY='calemday.lang';
const CIS_REGIONS=['RU','BY','KZ','KG','UZ','TJ','TM','AM','AZ','MD'];
const CIS_LANGS=['ru','be','kk','ky','uz','tg','tk','hy','az'];
const CIS_ZONES=new Set(['Europe/Moscow','Europe/Kaliningrad','Europe/Samara','Europe/Volgograd','Europe/Kirov','Europe/Astrakhan','Europe/Saratov','Europe/Ulyanovsk','Asia/Yekaterinburg','Asia/Omsk','Asia/Novosibirsk','Asia/Barnaul','Asia/Tomsk','Asia/Novokuznetsk','Asia/Krasnoyarsk','Asia/Irkutsk','Asia/Chita','Asia/Yakutsk','Asia/Khandyga','Asia/Vladivostok','Asia/Ust-Nera','Asia/Magadan','Asia/Sakhalin','Asia/Srednekolymsk','Asia/Kamchatka','Asia/Anadyr','Europe/Minsk','Asia/Almaty','Asia/Qostanay','Asia/Qyzylorda','Asia/Aqtobe','Asia/Aqtau','Asia/Atyrau','Asia/Oral','Asia/Bishkek','Asia/Tashkent','Asia/Samarkand','Asia/Dushanbe','Asia/Ashgabat','Asia/Yerevan','Asia/Baku','Europe/Chisinau']);
export function detect({stored,languages=[],timeZone=''}={}){
  if(stored==='ru'||stored==='en')return stored;
  if(CIS_ZONES.has(timeZone))return 'ru';
  for(const tag of languages){const [base,region]=String(tag).split('-');if(CIS_LANGS.includes(base?.toLowerCase())||CIS_REGIONS.includes(region?.toUpperCase()))return 'ru';}
  return 'en';
}
function current(){
  let stored=null;try{stored=localStorage.getItem(LANG_KEY);}catch{}
  let timeZone='';try{timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone;}catch{}
  return detect({stored,languages:globalThis.navigator?.languages||[globalThis.navigator?.language||''],timeZone});
}
export const lang=globalThis.document?current():'ru';
export const locale=lang==='ru'?'ru-RU':'en-GB';
const EN={
 'Calemday — место для ваших дней':'Calemday — a place for your days','Calemday — календарь':'Calemday — calendar','Calemday — вернуться в календарь':'Calemday — back to the calendar',
 'Добавить событие':'Add event','Хранение в облаке':'Cloud storage','От 320 сом в месяц. Оплата через Finik в профиле.':'From 320 som a month. Pay with Finik in your profile.','ТАРИФ':'PLAN','Всё из Calemday: календарь, события, повторы, облако':'Everything in Calemday: calendar, events, repeats, cloud','SuperTable: доходы, расходы, долги':'SuperTable: income, expenses, debts','Один вход для двух продуктов':'One sign-in for both products','Оплата через Finik: QR-код в приложении вашего банка. Разовая покупка, без автопродления.':'Pay with Finik: scan a QR code in your banking app. One-time purchase, no auto-renewal.','7 дней · тест':'7 days · test','1 месяц':'1 month','12 месяцев':'12 months','24 месяца':'24 months','36 месяцев':'36 months','Войдите, чтобы оплатить тариф.':'Sign in to pay for the plan.','Загружаем тариф…':'Loading your plan…','Тариф активен без срока.':'Your plan has no end date.','Тариф активен до':'Your plan is active until','Новая оплата продлит его.':'A new payment extends it.','Сейчас у вас бесплатный Calemday.':'You are on free Calemday.','Выгодно':'Best value','сом в месяц':'som a month','Без автопродления':'No auto-renewal','Только для проверки оплаты':'For testing payments only','сом':'som','Спасибо! Оплата обрабатывается, тариф включится в течение минуты.':'Thank you! The payment is being processed; your plan turns on within a minute.','Сначала откройте SuperTable один раз под этим аккаунтом, затем повторите оплату.':'Open SuperTable once with this account first, then try paying again.','Слишком много попыток. Подождите несколько минут.':'Too many attempts. Please wait a few minutes.','Не удалось открыть оплату Finik. Попробуйте позже.':'Could not open Finik payment. Please try later.','Импорт из Google Календаря':'Import from Google Calendar','Файл .ics или архив .zip из Google':'An .ics file or the .zip from Google','Выбрать файл':'Choose file','Как скачать файл из Google':'How to get the file from Google','Откройте calendar.google.com на компьютере.':'Open calendar.google.com on a computer.','Шестерёнка → Настройки → Импорт и экспорт.':'Gear icon → Settings → Import & export.','Нажмите «Экспорт», скачается архив .zip.':'Click “Export”: a .zip file downloads.','Выберите этот архив здесь, распаковывать не нужно.':'Choose that file here, no need to unzip it.','Google Календарь':'Google Calendar','Импорт событий':'Import events','Новых':'New','Уже есть':'Already here','Пропущено':'Skipped','Отмена':'Cancel','Импортировать':'Import','Нечего импортировать':'Nothing to import','повтор':'repeats','и ещё':'and','События сохранятся в вашем облачном календаре.':'Events will be saved to your cloud calendar.','События сохранятся в этом браузере.':'Events will be saved in this browser.','Повторы со сложным правилом добавлены одним днём:':'Repeats with complex rules are added as a single day:','Импортировано событий:':'Events imported:','В файле не найдено событий.':'No events found in the file.','Не удалось прочитать файл.':'Could not read the file.','Не удалось открыть архив.':'Could not open the archive.','В архиве нет файлов календаря (.ics).':'The archive has no calendar (.ics) files.','(без названия)':'(untitled)','Месяц':'Month','Год':'Year','6 лет':'6 years','Масштаб':'Zoom','Обзор':'Overview','Вперёд':'Forward','Без даты':'No end date','Готово':'Done','Без окончания':'No end','+ окончание':'+ end time','+30 мин':'+30 min','+1 ч':'+1 h','+2 ч':'+2 h','Часы':'Hours','Минуты':'Minutes','В этот день':'On this day','Когда':'When','Весь день':'All day','Сегодня':'Today','Завтра':'Tomorrow','Без повтора':'Never','Каждый год':'Every year','Повторять до':'Repeat until','Детали, адрес, ссылка…':'Details, address, link…',
 'Профиль':'Profile','Оформление':'Appearance','Данные':'Data','Безопасность':'Security','Гость':'Guest','Событий':'Events','В этом месяце':'This month','Повторяются':'Repeating','Облако':'Cloud','Этот браузер':'This browser','Часовой пояс:':'Time zone:','. События используют местные дату и время.':'. Events use local date and time.',
 'Сохраните копию событий или перенесите их с этого устройства в аккаунт.':'Keep a copy of your events or move them from this device to your account.','Почта и пароль общие с SuperTable и меняются там.':'Your email and password are shared with SuperTable and are changed there.',
 'Возможности':'Features','Тарифы':'Plans','Войти':'Sign in','Вход':'Sign in','Входим…':'Signing in…','Аккаунт':'Account','Мой аккаунт':'My account','Назад':'Back','Закрыть':'Close',
 'Планируйте дни':'Plan your days','с':'with','цветом':'color','и ясностью':'and clarity',
 'Задачи, события и цели в простом и красивом календаре. Вход с аккаунтом SuperTable.':'Tasks, events and goals in a simple, beautiful calendar. Sign in with your SuperTable account.',
 'Войти с аккаунтом SuperTable':'Sign in with SuperTable','Попробовать без входа':'Try without an account','Нет аккаунта?':'No account?','Зарегистрируйтесь в SuperTable':'Sign up at SuperTable',', это бесплатно.':', it’s free.',
 'Календарь Calemday на декабрь 2026 с цветными событиями':'Calemday calendar for December 2026 with colourful events',
 'Планировать спокойно':'Plan with calm','Ничего лишнего: только дни, события и то, что важно.':'Nothing extra: just your days, your events and what matters.',
 'Месяцы рядом':'Months side by side','Видно сразу три месяца, а под ними общая шкала чисел. Листайте вперёд и назад на годы.':'See three months at once on one shared date scale. Scroll years ahead or back.',
 'Повторы без хлопот':'Effortless repeats','Каждый день, неделю, месяц или год. Дни рождения 29 февраля появятся только в високосные годы.':'Daily, weekly, monthly or yearly. Birthdays on 29 February only show in leap years.',
 'Быстрый поиск':'Quick search','Найдите месяц или событие по названию, заметке или дате прямо с клавиатуры.':'Find a month or an event by title, note or date right from the keyboard.',
 'В облаке':'In the cloud','После входа события сохраняются в аккаунте и доступны на телефоне и компьютере.':'Once you sign in, events are saved to your account and available on phone and computer.',
 'Один аккаунт для двух продуктов':'One account, two products','Календарь и учёт денег под одной почтой и паролем.':'Your calendar and your money tracker under one email and password.',
 'БЕСПЛАТНО':'FREE','ТАРИФ':'PLAN','СЕЙЧАС':'NOW','В РАЗРАБОТКЕ':'COMING SOON','Без оплаты':'Free',
 'Календарь, события и повторы':'Calendar, events and repeats','Хранение в облаке после входа':'Cloud storage after sign-in','Поиск и экспорт событий':'Search and event export',
 'Всё из Calemday':'Everything in Calemday','Доступ к SuperTable: доходы, расходы, долги':'SuperTable access: income, expenses, debts','Один вход на supertable.day':'One sign-in across supertable.day',
 'Онлайн-оплата скоро. Пока тариф подключается по запросу.':'Online payment is coming soon. For now the plan is enabled on request.',
 'Календарь, события и повторы. Без входа события хранятся в этом браузере, после входа в облаке.':'Calendar, events and repeats. Without an account events stay in this browser; after sign-in they are in the cloud.',
 'Один аккаунт для Calemday и SuperTable. Тариф включается вручную, онлайн-оплата пока не подключена.':'One account for Calemday and SuperTable. The plan is enabled manually; online payment is not connected yet.',
 'Найти месяц или событие':'Search month or event','Поиск месяцев и событий':'Search months and events','Результаты поиска':'Search results','Ничего не найдено':'Nothing found','Перейти к месяцу':'Go to month','Повторяется':'Repeats',
 'На этом устройстве':'On this device','Облачный календарь':'Cloud calendar','Облако не подключено':'Cloud not connected',
 'Включить минимализм':'Minimal view','Раскрыть таблицу':'Show full sheet','Выбор года':'Year','Сегодня ↓':'Today ↓','Календарь':'Calendar','Число':'Day','Дата':'Date',
 'День открыт для новых планов':'A day open for new plans','добавить событие':'add event',
 'Ваше пространство':'Your space','Имя на этом устройстве':'Name on this device','Сохранить имя':'Save name','Имя сохранено на этом устройстве':'Name saved on this device','Не удалось сохранить имя':'Could not save the name',
 'События используют местные дату и время. Часовой пояс:':'Events use local date and time. Time zone:','Экспорт событий JSON':'Export events (JSON)','Выйти':'Sign out',
 'Локальный режим · данные хранятся в этом браузере':'Local mode · data is stored in this browser','Тариф:':'Plan:','Открыть SuperTable':'Open SuperTable',
 'Перенести в аккаунт события с этого устройства':'Move events from this device to your account','Перенесено событий:':'Events moved:',
 'Новое событие':'New event','Редактировать событие':'Edit event','Редактировать всю серию':'Edit the whole series','Название':'Title','Что запланируем?':'What’s the plan?',
 'Начало':'Start','Окончание':'End','Повтор':'Repeat','Не повторять':'Does not repeat','Каждый день':'Every day','Каждую неделю':'Every week','Каждый месяц':'Every month','Каждый год · день рождения':'Every year · birthday',
 'Повторять до (необязательно)':'Repeat until (optional)','Изменение и удаление относятся ко всей серии. 29 февраля — только в високосные годы; 31 число — только в месяцы с этим днём.':'Edits and deletion apply to the whole series. 29 February repeats only in leap years; the 31st only in months that have it.',
 'Заметка':'Note','Удалить':'Delete','Новое':'New','Сохранить':'Save','Сохранено':'Saved','Удалить событие?':'Delete this event?','Удалить всю серию повторяющихся событий?':'Delete the whole repeating series?',
 'Используйте почту и пароль от SuperTable.':'Use your SuperTable email and password.','Электронная почта':'Email','Пароль':'Password','Показать пароль':'Show password','Скрыть пароль':'Hide password',
 'Забыли пароль?':'Forgot password?','Зарегистрироваться':'Sign up',
 'Регистрация и восстановление пароля проходят в SuperTable. Локальные события этого браузера не переносятся в аккаунт автоматически.':'Sign-up and password reset happen at SuperTable. Events kept in this browser are not moved to your account automatically.',
 'Проверьте адрес почты и пароль.':'Check your email and password.','Подтвердите почту по ссылке из письма SuperTable, затем войдите.':'Confirm your email with the link from SuperTable, then sign in.',
 'Слишком много попыток. Подождите немного и попробуйте снова.':'Too many attempts. Please wait a little and try again.','Нет соединения с сервером входа. Проверьте интернет и попробуйте снова.':'Can’t reach the sign-in server. Check your connection and try again.','Не удалось войти.':'Could not sign in.',
 'Локальные данные повреждены.':'Local data is damaged.','Облако Calemday ещё не подключено в Supabase. Попробуйте позже.':'Calemday cloud is not set up yet. Please try later.',
 'Облачное хранение ещё не подключено. Выйдите, чтобы использовать локальный календарь.':'Cloud storage is not connected yet. Sign out to use the local calendar.','Облачное хранение ещё не подключено.':'Cloud storage is not connected yet.',
 'Введите название до 200 символов.':'Enter a title up to 200 characters.','Проверьте дату.':'Check the date.','Окончание повтора не может быть раньше события.':'The repeat end can’t be before the event.','Время окончания должно быть позже начала.':'End time must be after start time.',
 'Тема':'Theme','Выбрать тему':'Choose your theme','Светлая тема':'Light theme','Сине-сиреневая тема':'Lavender theme','Зелёная тема':'Green theme','Тёмная тема':'Dark theme','Язык':'Language','Сменить тему':'Change theme','Сменить язык на английский':'Switch to English','Сменить язык на русский':'Switch to Russian',
};
const norm=s=>s.replace(/ /g,' ').trim();
export const t=s=>lang==='ru'?s:(EN[norm(s)]??s);
export const monthNames=lang==='ru'?['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь']:['January','February','March','April','May','June','July','August','September','October','November','December'];
export const weekdaysShort=lang==='ru'?['вс','пн','вт','ср','чт','пт','сб']:['Su','Mo','Tu','We','Th','Fr','Sa'];
const ATTRS=['placeholder','aria-label','title','alt'];
// Translates text nodes and labelled attributes in place, keeping surrounding spaces.
export function applyStatic(root=document){
  document.documentElement.lang=lang;
  if(lang==='ru')return;
  document.title=t(document.title);
  const walker=document.createTreeWalker(root.body||root,NodeFilter.SHOW_TEXT);
  for(let node=walker.nextNode();node;node=walker.nextNode()){
    const raw=node.nodeValue,key=norm(raw);
    if(!key||!(key in EN))continue;
    node.nodeValue=raw.replace(/^[\s ]*/,m=>m)+'' ;
    const lead=raw.match(/^[\s ]*/)[0],trail=raw.match(/[\s ]*$/)[0];
    node.nodeValue=lead+EN[key]+trail;
  }
  for(const el of (root.body||root).querySelectorAll(ATTRS.map(a=>`[${a}]`).join(',')))for(const a of ATTRS){const v=el.getAttribute(a);if(v&&norm(v) in EN)el.setAttribute(a,EN[norm(v)]);}
}
export function setLang(next){try{localStorage.setItem(LANG_KEY,next);}catch{}location.reload();}
